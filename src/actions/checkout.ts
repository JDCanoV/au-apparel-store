"use server";

import { redirect } from "next/navigation";
import { eq, inArray, sql } from "drizzle-orm";

import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { getDb } from "@/lib/db";
import { cartItems, carts, orderItems, orders, stockReservations } from "@/lib/db/schema";
import { env, shippingConfig } from "@/lib/env";
import { calcOrderTotals, gstFromInclusiveCents } from "@/lib/money";
import { getStripe } from "@/lib/stripe";

const RESERVATION_TTL_MINUTES = 30;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Crea la orden (pending), reserva el stock de forma atómica y abre una
 * Stripe Checkout Session. Todos los precios se leen de la DB en el
 * servidor: el cliente nunca envía precios.
 */
export async function startCheckout(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const shippingMethod =
    String(formData.get("shipping_method") ?? "standard") === "express"
      ? ("express" as const)
      : ("standard" as const);

  if (!EMAIL_RE.test(email)) throw new Error("Ingresá un email válido.");

  const db = getDb();
  const cart = await getExistingCart();
  if (!cart) throw new Error("Tu carrito está vacío.");

  const lines = await getCartDetailed(cart.id);
  if (lines.length === 0) throw new Error("Tu carrito está vacío.");

  // Validación temprana de stock (la garantía real es la función atómica)
  for (const line of lines) {
    if (!line.trackInventory || line.allowBackorder) continue;
    const available = line.stockAvailable ?? 0;
    if (available < line.quantity) {
      throw new Error(
        `Sin stock suficiente de ${line.productTitle} (${line.variantTitle}). Disponible: ${available}.`,
      );
    }
  }

  const totals = calcOrderTotals(
    lines.map((l) => ({ unitPriceCents: l.unitPriceCents, quantity: l.quantity })),
    shippingMethod,
    shippingConfig,
  );

  // 1) Orden pendiente + snapshots de líneas
  const [order] = await db
    .insert(orders)
    .values({
      email,
      shipping_method: shippingMethod,
      subtotal_cents: totals.subtotalCents,
      discount_total_cents: totals.discountCents,
      shipping_total_cents: totals.shippingCents,
      gst_total_cents: totals.gstTotalCents,
      grand_total_cents: totals.grandTotalCents,
    })
    .returning();

  await db.insert(orderItems).values(
    lines.map((line) => {
      const lineTotal = line.unitPriceCents * line.quantity;
      return {
        order_id: order.id,
        variant_id: line.variantId,
        product_title: line.productTitle,
        variant_title: line.variantTitle,
        sku: line.sku,
        unit_price_cents: line.unitPriceCents,
        quantity: line.quantity,
        line_subtotal_cents: lineTotal,
        line_discount_cents: 0,
        line_gst_cents: gstFromInclusiveCents(lineTotal),
        line_total_cents: lineTotal,
      };
    }),
  );

  // 2) Reservar stock (atómico, con TTL). Si falla, liberar y cancelar.
  const reservationIds: string[] = [];
  try {
    for (const line of lines) {
      const rows = (await db.execute(sql`
        select reserve_stock(
          ${line.variantId}::uuid,
          ${line.quantity}::int,
          now() + ${`${RESERVATION_TTL_MINUTES} minutes`}::interval,
          ${cart.id}::uuid,
          null
        ) as reservation_id
      `)) as unknown as Array<{ reservation_id: string }>;

      const reservationId = rows[0]?.reservation_id;
      if (!reservationId) throw new Error("No se pudo reservar el stock.");
      reservationIds.push(reservationId);
    }
  } catch (err) {
    for (const id of reservationIds) {
      await db.execute(sql`select release_stock(${id}::uuid)`);
    }
    await db
      .update(orders)
      .set({ payment_status: "cancelled", cancelled_at: new Date() })
      .where(eq(orders.id, order.id));
    throw new Error(
      "Sin stock suficiente para completar la compra. Actualizá el carrito e intentá de nuevo.",
    );
  }

  await db
    .update(stockReservations)
    .set({ order_id: order.id })
    .where(inArray(stockReservations.id, reservationIds));

  // 3) Stripe Checkout (dynamic payment methods: Card, Apple/Google Pay,
  //    Link, Afterpay, Zip — habilitados en el Dashboard).
  const stripe = getStripe();
  const siteUrl = env.NEXT_PUBLIC_SITE_URL;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    locale: "en-AU",
    currency: "aud",
    client_reference_id: order.id,
    customer_email: email,
    metadata: { order_id: order.id, order_ref: order.order_ref ?? "" },
    line_items: lines.map((line) => ({
      quantity: line.quantity,
      price_data: {
        currency: "aud",
        unit_amount: line.unitPriceCents, // GST incluido
        tax_behavior: "inclusive",
        product_data: { name: `${line.productTitle} — ${line.variantTitle}` },
      },
    })),
    shipping_options: [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: { amount: totals.shippingCents, currency: "aud" },
          display_name:
            shippingMethod === "express"
              ? "Express Post (1-2 días hábiles)"
              : "Standard (2-6 días hábiles)",
        },
      },
    ],
    shipping_address_collection: { allowed_countries: ["AU"] },
    phone_number_collection: { enabled: true },
    billing_address_collection: "required",
    consent_collection: { terms_of_service: "required" },
    expires_at: Math.floor(Date.now() / 1000) + RESERVATION_TTL_MINUTES * 60,
    success_url: `${siteUrl}/checkout/processing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/cart`,
  });

  // 4) Persistir referencias de la sesión
  await db
    .update(orders)
    .set({ stripe_checkout_session_id: session.id })
    .where(eq(orders.id, order.id));
  await db
    .update(stockReservations)
    .set({ stripe_checkout_session_id: session.id })
    .where(inArray(stockReservations.id, reservationIds));

  // 5) Cerrar el carrito (las reservas ya cubren el stock)
  await db.delete(cartItems).where(eq(cartItems.cart_id, cart.id));
  await db.update(carts).set({ status: "converted" }).where(eq(carts.id, cart.id));

  if (!session.url) throw new Error("Stripe no devolvió una URL de pago.");
  redirect(session.url);
}
