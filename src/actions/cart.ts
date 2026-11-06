"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";

import { getExistingCart, getOrCreateCart } from "@/lib/cart";
import { getDb } from "@/lib/db";
import { cartItems, variants } from "@/lib/db/schema";
import { cartMessages } from "@/lib/i18n/messages/cart";
import { getLocale } from "@/lib/i18n/server";

const MAX_QTY_PER_LINE = 20;

function normalizeQuantity(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_QTY_PER_LINE, Math.max(1, Math.trunc(value)));
}

export async function addToCart(variantId: string, quantity = 1) {
  const locale = await getLocale();
  const t = cartMessages[locale];
  const db = getDb();
  const qty = normalizeQuantity(quantity);

  const [variant] = await db
    .select({ id: variants.id, priceCents: variants.price_cents, status: variants.status })
    .from(variants)
    .where(and(eq(variants.id, variantId), eq(variants.status, "active")))
    .limit(1);

  if (!variant) throw new Error(t.errors.variantUnavailable);

  const cart = await getOrCreateCart();

  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.cart_id, cart.id), eq(cartItems.variant_id, variantId)))
    .limit(1);

  const nextQuantity = normalizeQuantity((existing?.quantity ?? 0) + qty);

  if (existing) {
    await db
      .update(cartItems)
      .set({ quantity: nextQuantity })
      .where(eq(cartItems.id, existing.id));
  } else {
    await db.insert(cartItems).values({
      cart_id: cart.id,
      variant_id: variantId,
      quantity: nextQuantity,
      unit_price_cents: variant.priceCents,
    });
  }

  revalidatePath("/cart");
  revalidatePath("/shop");
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/** Verifica que la línea pertenezca al carrito del visitante actual. */
async function assertItemOwnership(itemId: string): Promise<string> {
  const locale = await getLocale();
  const t = cartMessages[locale];
  const cart = await getExistingCart();
  if (!cart) throw new Error(t.errors.noActiveCart);

  const [item] = await db()
    .select({ id: cartItems.id })
    .from(cartItems)
    .where(and(eq(cartItems.id, itemId), eq(cartItems.cart_id, cart.id)))
    .limit(1);

  if (!item) throw new Error(t.errors.itemNotBelong);
  return cart.id;
}

// helper de acceso perezoso (evita instanciar el cliente a nivel de módulo)
function db() {
  return getDb();
}

export async function updateCartItem(itemId: string, quantity: number) {
  const dbc = db();
  await assertItemOwnership(itemId);

  const qty = Math.trunc(quantity);
  if (qty <= 0) {
    await dbc.delete(cartItems).where(eq(cartItems.id, itemId));
  } else {
    await dbc
      .update(cartItems)
      .set({ quantity: normalizeQuantity(qty) })
      .where(eq(cartItems.id, itemId));
  }

  revalidatePath("/cart");
  revalidatePath("/", "layout");
}

export async function removeCartItem(itemId: string) {
  await assertItemOwnership(itemId);
  await db().delete(cartItems).where(eq(cartItems.id, itemId));
  revalidatePath("/cart");
  revalidatePath("/", "layout");
}

/** Wrapper para usar como `action` de un <form> en el Server Component. */
export async function removeCartItemFormAction(formData: FormData) {
  const itemId = String(formData.get("item_id") ?? "");
  if (!itemId) return;
  await removeCartItem(itemId);
}

/** Wrapper para actualizar cantidad como `action` de un <form> */
export async function updateCartItemFormAction(formData: FormData) {
  const itemId = String(formData.get("item_id") ?? "");
  const quantity = Number(formData.get("quantity") ?? 1);
  if (!itemId) return;
  await updateCartItem(itemId, quantity);
}
