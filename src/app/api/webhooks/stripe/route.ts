import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";

import { getDb } from "@/lib/db";
import { webhookEvents } from "@/lib/db/schema";
import { requireEnv } from "@/lib/env";
import {
  flagDispute,
  markOrderPaid,
  recordRefund,
  releaseOrderReservations,
} from "@/lib/orders";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Webhook de Stripe.
 *   1. Verifica la firma con el body CRUDO (nunca req.json()).
 *   2. Registra el evento con unique (provider, event_id) → idempotencia.
 *   3. Procesa y responde 200 rápido. El trabajo pesado va a una cola.
 */
export async function POST(req: Request) {
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Falta la firma de Stripe", { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      requireEnv("STRIPE_WEBHOOK_SECRET"),
    );
  } catch (err) {
    return new Response(
      `Firma inválida: ${err instanceof Error ? err.message : "error"}`,
      { status: 400 },
    );
  }

  const db = getDb();

  // Idempotencia: insert-first. Si ya existe, es un reintento de Stripe.
  const inserted = await db
    .insert(webhookEvents)
    .values({
      provider: "stripe",
      event_id: event.id,
      event_type: event.type,
      payload: event as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing()
    .returning({ id: webhookEvents.id });

  if (inserted.length === 0) {
    return Response.json({ received: true, duplicate: true });
  }

  const eventRowId = inserted[0].id;

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await markOrderPaid(event.data.object as Stripe.Checkout.Session);
        break;

      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await releaseOrderReservations(event.data.object as Stripe.Checkout.Session);
        break;

      case "charge.refunded":
        await recordRefund(event.data.object as Stripe.Charge);
        break;

      case "charge.dispute.created":
        await flagDispute(event.data.object as Stripe.Dispute);
        break;

      default:
        await db
          .update(webhookEvents)
          .set({ status: "ignored", processed_at: new Date() })
          .where(eq(webhookEvents.id, eventRowId));
        return Response.json({ received: true, ignored: true });
    }

    await db
      .update(webhookEvents)
      .set({ status: "processed", processed_at: new Date() })
      .where(eq(webhookEvents.id, eventRowId));
  } catch (err) {
    await db
      .update(webhookEvents)
      .set({
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
        attempts: sql`${webhookEvents.attempts} + 1`,
      })
      .where(eq(webhookEvents.id, eventRowId));

    // 500 → Stripe reintenta (hasta 3 días). El handler es idempotente.
    return new Response("Error procesando el evento", { status: 500 });
  }

  return Response.json({ received: true });
}
