import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { cartItems, carts, inventory, products, variants } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";

export const CART_COOKIE = "cart_token";
const CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 días

/** Carrito activo del visitante, o null. Solo lectura. */
export async function getExistingCart() {
  const token = (await cookies()).get(CART_COOKIE)?.value;
  if (!token) return null;

  const db = getDb();
  const [cart] = await db
    .select()
    .from(carts)
    .where(and(eq(carts.token, token), eq(carts.status, "active")))
    .limit(1);

  return cart ?? null;
}

/**
 * Devuelve el carrito activo o crea uno nuevo.
 * IMPORTANTE: escribe cookie → solo puede llamarse desde server action o
 * route handler, nunca desde el render de un Server Component.
 */
export async function getOrCreateCart() {
  const existing = await getExistingCart();
  if (existing) return existing;

  const db = getDb();
  const token = crypto.randomUUID();
  const [created] = await db.insert(carts).values({ token }).returning();

  (await cookies()).set(CART_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CART_COOKIE_MAX_AGE,
  });

  return created;
}

/** Líneas del carrito con datos de variante/producto y stock disponible. */
export async function getCartDetailed(cartId: string) {
  const db = getDb();
  return db
    .select({
      itemId: cartItems.id,
      variantId: variants.id,
      quantity: cartItems.quantity,
      unitPriceCents: variants.price_cents,
      productTitle: products.title,
      productSlug: products.slug,
      variantTitle: variants.title,
      sku: variants.sku,
      stockAvailable: inventory.stock_available,
      allowBackorder: variants.allow_backorder,
      trackInventory: variants.track_inventory,
    })
    .from(cartItems)
    .innerJoin(variants, eq(variants.id, cartItems.variant_id))
    .innerJoin(products, eq(products.id, variants.product_id))
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(eq(cartItems.cart_id, cartId))
    .orderBy(cartItems.added_at);
}

export type CartLineDetail = Awaited<ReturnType<typeof getCartDetailed>>[number];

/**
 * Total de unidades en el carrito activo del visitante, o 0 si no hay DB o carrito.
 */
export async function getCartItemCount(): Promise<number> {
  if (!isDbConfigured) return 0;
  try {
    const cart = await getExistingCart();
    if (!cart) return 0;

    const db = getDb();
    const items = await db
      .select({ quantity: cartItems.quantity })
      .from(cartItems)
      .where(eq(cartItems.cart_id, cart.id));

    return items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  } catch {
    return 0;
  }
}
