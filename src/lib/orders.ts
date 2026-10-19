import { and, eq, sql } from "drizzle-orm";
import type Stripe from "stripe";

import { getDb } from "@/lib/db";
import {
  orderAddresses,
  orderEvents,
  orders,
  payments,
  stockReservations,
} from "@/lib/db/schema";

const AU_STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"] as const;

type LooseSession = Stripe.Checkout.Session & {
  shipping_details?: { name?: string | null; address?: Stripe.Address | null } | null;
  collected_information?: {
    shipping_details?: { name?: string | null; address?: Stripe.Address | null } | null;
  } | null;
};

function mapPaymentMethod(type: string | undefined) {
  switch (type) {
    case "card":
      return "card" as const;
    case "afterpay_clearpay":
      return "afterpay_clearpay" as const;
    case "zip":
      return "zip" as const;
    case "link":
      return "link" as const;
    default:
      return "other" as const;
  }
}

function paymentIntentId(session: Stripe.Checkout.Session): string | null {
  const pi = session.payment_intent;
  if (!pi) return null;
  return typeof pi === "string" ? pi : pi.id;
}

/**
 * Pago confirmado: commit de reservas + orden paid + dirección + pago.
 * Idempotente: si la orden ya está paid, no hace nada.
 */
export async function markOrderPaid(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return; // esperar async_payment_succeeded

  const orderId = session.metadata?.order_id;
  if (!orderId) return;

  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.payment_status === "paid") return;

  // Convertir reservas en ventas (la función SQL es idempotente y maneja
  // el caso de reserva expirada reintentando descontar stock).
  const reservations = await db
    .select()
    .from(stockReservations)
    .where(
      and(
        eq(stockReservations.order_id, order.id),
        eq(stockReservations.status, "active"),
      ),
    );

  for (const reservation of reservations) {
    await db.execute(sql`select commit_stock(${reservation.id}::uuid)`);
  }

  // Dirección de envío (Stripe la colecta durante el checkout)
  const details =
    (session as LooseSession).collected_information?.shipping_details ??
    (session as LooseSession).shipping_details ??
    null;

  const address = details?.address;
  const state = address?.state?.toUpperCase() ?? "";
  if (
    details &&
    address?.line1 &&
    address.city &&
    address.postal_code &&
    /^\d{4}$/.test(address.postal_code) &&
    (AU_STATES as readonly string[]).includes(state)
  ) {
    const [firstName, ...rest] = (details.name ?? "Cliente").trim().split(/\s+/);
    await db
      .insert(orderAddresses)
      .values({
        order_id: order.id,
        kind: "shipping",
        first_name: firstName || "Cliente",
        last_name: rest.join(" ") || "",
        line1: address.line1,
        line2: address.line2,
        suburb: address.city,
        state,
        postcode: address.postal_code,
        country: (address.country ?? "AU").slice(0, 2),
        phone: session.customer_details?.phone ?? null,
      })
      .onConflictDoNothing();
  } else {
    await db.insert(orderEvents).values({
      order_id: order.id,
      event_type: "address_missing",
      message: "Pago confirmado pero la dirección de envío no pudo validarse; revisar en Stripe.",
    });
  }

  const pi = paymentIntentId(session);
  const method = mapPaymentMethod(session.payment_method_types?.[0]);

  await db
    .update(orders)
    .set({
      payment_status: "paid",
      placed_at: new Date(),
      stripe_payment_intent_id: pi,
    })
    .where(eq(orders.id, order.id));

  await db
    .insert(payments)
    .values({
      order_id: order.id,
      stripe_payment_intent_id: pi,
      method,
      amount_cents: session.amount_total ?? order.grand_total_cents,
      status: "succeeded",
      metadata: { stripe_session_id: session.id },
    })
    .onConflictDoNothing();

  await db.insert(orderEvents).values({
    order_id: order.id,
    event_type: "payment_captured",
    message: `Pago confirmado (${method}).`,
  });

  // TODO(fase 2): encolar email de confirmación (Resend/QStash), no aquí.
}

/** Sesión expirada/fallida: liberar reservas y cerrar la orden. */
export async function releaseOrderReservations(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId) return;

  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.payment_status === "paid") return;

  const reservations = await db
    .select()
    .from(stockReservations)
    .where(
      and(
        eq(stockReservations.order_id, order.id),
        eq(stockReservations.status, "active"),
      ),
    );

  for (const reservation of reservations) {
    await db.execute(sql`select release_stock(${reservation.id}::uuid, 'expired')`);
  }

  await db
    .update(orders)
    .set({ payment_status: "failed", cancelled_at: new Date() })
    .where(eq(orders.id, order.id));

  await db.insert(orderEvents).values({
    order_id: order.id,
    event_type: "checkout_expired",
    message: "Checkout expirado/cancelado: stock liberado.",
  });
}

/** Sincroniza reembolsos agregados desde el cargo de Stripe. */
export async function recordRefund(charge: Stripe.Charge) {
  const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!pi) return;

  const db = getDb();
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.stripe_payment_intent_id, pi))
    .limit(1);
  if (!payment) return;

  const refunded = charge.amount_refunded;
  const fully = refunded >= charge.amount;

  await db
    .update(payments)
    .set({
      amount_refunded_cents: refunded,
      stripe_charge_id: charge.id,
      status: fully ? "refunded" : "partially_refunded",
    })
    .where(eq(payments.id, payment.id));

  await db
    .update(orders)
    .set({
      amount_refunded_cents: refunded,
      payment_status: fully ? "refunded" : "partially_refunded",
    })
    .where(eq(orders.id, payment.order_id));

  await db.insert(orderEvents).values({
    order_id: payment.order_id,
    event_type: "refund",
    message: `Reembolso registrado: ${refunded} centavos AUD.`,
  });
}

/** Disputa abierta: dejar rastro en el timeline del pedido. */
export async function flagDispute(dispute: Stripe.Dispute) {
  const pi =
    typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
  if (!pi) return;

  const db = getDb();
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.stripe_payment_intent_id, pi))
    .limit(1);
  if (!payment) return;

  await db.insert(orderEvents).values({
    order_id: payment.order_id,
    event_type: "dispute",
    message: `Disputa abierta (${dispute.reason ?? "sin motivo"}). Revisar en Stripe.`,
  });
}
