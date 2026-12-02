import { eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { commitOrderStock } from "./admin-orders";
import { getDb } from "./db";
import {
  cartItems,
  carts,
  orderAddresses,
  orderEvents,
  orderItems,
  orders,
  payments,
  stockReservations,
} from "./db/schema";
import type * as schema from "./db/schema";
import {
  GiftCardError,
  captureGiftCardHold,
  getGiftCardByCode,
  giftCardAvailableCents,
  holdGiftCard,
  isGiftCardUsable,
  normalizeGiftCardCode,
} from "./gift-cards";
import { calcOrderTotals, gstFromInclusiveCents } from "./money";
import { shippingConfigFromZone, type ZonePricing } from "./shipping";

export type CheckoutDb = PostgresJsDatabase<typeof schema>;
export type CheckoutTx = Parameters<Parameters<CheckoutDb["transaction"]>[0]>[0];
export type CheckoutExecutor = CheckoutDb | CheckoutTx;

export type CheckoutCustomerInput =
  | {
      delivery_method?: "shipping";
      customer_name: string;
      line1: string;
      suburb: string;
      city: string;
      postcode: string;
      whatsapp: string;
      shipping_method?: "standard" | "express";
    }
  | {
      delivery_method: "pickup";
      customer_name: string;
      whatsapp: string;
    };

export interface CheckoutLineItem {
  variantId: string;
  quantity: number;
  unitPriceCents: number;
  productTitle: string;
  variantTitle: string;
  sku: string;
  trackInventory?: boolean;
  allowBackorder?: boolean;
  stockAvailable?: number | null;
}

export interface PlaceCheckoutOrderParams {
  input: CheckoutCustomerInput;
  lines: CheckoutLineItem[];
  shippingZone?: (ZonePricing & { id: string }) | null;
  cartId?: string | null;
  giftCardCode?: string | null;
}

export interface PlaceCheckoutOrderResult {
  orderId: string;
  grandTotalCents: number;
  giftCardTotalCents: number;
  paymentMethod: "bank_transfer" | "gift_card";
  paymentStatus: "pending" | "paid";
}

/**
 * Domain function for creating an order with transfer checkout and optional gift card payment.
 *
 * Rules:
 * - Subtotal, shipping, GST, and grand_total_cents do NOT change.
 * - gift_card_total_cents = min(available, grandTotal).
 * - Partial (applied < total): payment_method 'bank_transfer', status 'pending',
 *   two payment rows (gift_card 'processing', bank_transfer 'requires_action').
 * - Total (applied = total): payment_method 'gift_card', status 'paid',
 *   captureGiftCardHold + commit_stock, one payment row 'succeeded',
 *   order_event 'payment_confirmed' by 'system'.
 * - Atomic inside transaction: if hold fails (GiftCardError), rollback without order.
 */
export async function placeCheckoutOrder(
  params: PlaceCheckoutOrderParams,
  executor: CheckoutExecutor = getDb(),
): Promise<PlaceCheckoutOrderResult> {
  const { input, lines, shippingZone, cartId, giftCardCode } = params;

  if (lines.length === 0) {
    throw new Error("EMPTY_CART");
  }

  const isPickup = input.delivery_method === "pickup";
  if (!isPickup && !shippingZone) {
    throw new Error("SHIPPING_ZONE_REQUIRED");
  }

  const shippingInfo = shippingZone
    ? shippingConfigFromZone(shippingZone)
    : { config: { standardCents: 0, expressCents: 0 }, expressAvailable: false };

  const shippingMethod = isPickup ? "pickup" : (input.shipping_method ?? "standard");
  if (shippingMethod === "express" && !shippingInfo.expressAvailable) {
    throw new Error("EXPRESS_NOT_AVAILABLE");
  }

  const totals = calcOrderTotals(
    lines.map((l) => ({ unitPriceCents: l.unitPriceCents, quantity: l.quantity })),
    shippingMethod,
    shippingInfo.config,
  );

  let normalizedCardCode: string | null = null;
  let appliedGiftCardCents = 0;

  if (giftCardCode && giftCardCode.trim() !== "") {
    normalizedCardCode = normalizeGiftCardCode(giftCardCode);
    if (!normalizedCardCode) {
      throw new GiftCardError("Código de tarjeta no válido", "CODE_INVALID");
    }

    const card = await getGiftCardByCode(executor, normalizedCardCode);
    if (!card || !isGiftCardUsable(card)) {
      throw new GiftCardError(
        "La tarjeta no es válida o no está disponible",
        "GIFT_CARD_INSUFFICIENT",
      );
    }

    const available = giftCardAvailableCents(card);
    if (available <= 0) {
      throw new GiftCardError(
        "Saldo insuficiente en la tarjeta de regalo",
        "GIFT_CARD_INSUFFICIENT",
      );
    }

    appliedGiftCardCents = Math.min(available, totals.grandTotalCents);
  }

  const isFullGiftCard =
    appliedGiftCardCents > 0 && appliedGiftCardCents === totals.grandTotalCents;
  const paymentMethod = isFullGiftCard ? "gift_card" : "bank_transfer";
  const paymentStatus = isFullGiftCard ? "paid" : "pending";

  const runInTx = async (tx: CheckoutTx): Promise<PlaceCheckoutOrderResult> => {
    // 1) Insert order
    const [order] = await tx
      .insert(orders)
      .values({
        email: null,
        customer_name: input.customer_name,
        phone: input.whatsapp,
        shipping_method: shippingMethod,
        shipping_zone_id: isPickup ? null : shippingZone!.id,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        fulfillment_status: "unfulfilled",
        subtotal_cents: totals.subtotalCents,
        discount_total_cents: totals.discountCents,
        shipping_total_cents: totals.shippingCents,
        gst_total_cents: totals.gstTotalCents,
        grand_total_cents: totals.grandTotalCents,
        gift_card_total_cents: appliedGiftCardCents,
        placed_at: sql`now()`,
        expires_at: sql`now() + interval '24 hours'`,
      })
      .returning({ id: orders.id });

    // 2) Insert order items
    await tx.insert(orderItems).values(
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

    // 3) Insert shipping address (skipped for pickup orders)
    if (input.delivery_method !== "pickup") {
      await tx.insert(orderAddresses).values({
        order_id: order.id,
        kind: "shipping",
        first_name: input.customer_name,
        last_name: null,
        line1: input.line1,
        suburb: input.suburb,
        city: input.city,
        state: null,
        postcode: input.postcode,
        country: "AU",
        phone: input.whatsapp,
      });
    }

    // 4) Reserve stock for 24 hours
    const reservationIds: string[] = [];
    for (const line of lines) {
      const rows = (await tx.execute(sql`
        select reserve_stock(
          ${line.variantId}::uuid,
          ${line.quantity}::int,
          now() + interval '24 hours',
          ${cartId ?? null}::uuid,
          null
        ) as reservation_id
      `)) as unknown as Array<{ reservation_id: string }>;

      const reservationId = rows[0]?.reservation_id;
      if (!reservationId) {
        throw new Error("STOCK_INSUFICIENTE");
      }
      reservationIds.push(reservationId);
    }

    await tx
      .update(stockReservations)
      .set({ order_id: order.id })
      .where(inArray(stockReservations.id, reservationIds));

    // 5) Hold gift card if applied
    if (appliedGiftCardCents > 0 && normalizedCardCode) {
      await holdGiftCard(tx, {
        code: normalizedCardCode,
        orderId: order.id,
        amountCents: appliedGiftCardCents,
      });
    }

    // 6) Resolve payments and events
    if (isFullGiftCard) {
      // Total (applied = total): capture hold, commit stock, mark paid
      await captureGiftCardHold(tx, order.id);
      await commitOrderStock(tx, order.id, "Pagado con tarjeta de regalo");

      await tx.insert(payments).values({
        order_id: order.id,
        provider: "gift_card",
        method: "gift_card",
        status: "succeeded",
        amount_cents: totals.grandTotalCents,
      });

      await tx.insert(orderEvents).values({
        order_id: order.id,
        event_type: "payment_confirmed",
        message: "Pagado con tarjeta de regalo",
        created_by: "system",
      });
    } else if (appliedGiftCardCents > 0) {
      // Partial: two rows in payments
      await tx.insert(payments).values([
        {
          order_id: order.id,
          provider: "gift_card",
          method: "gift_card",
          status: "processing",
          amount_cents: appliedGiftCardCents,
        },
        {
          order_id: order.id,
          provider: "bank_transfer",
          method: "bank_transfer",
          status: "requires_action",
          amount_cents: totals.grandTotalCents - appliedGiftCardCents,
        },
      ]);
    } else {
      // Standard bank transfer
      await tx.insert(payments).values({
        order_id: order.id,
        provider: "bank_transfer",
        method: "bank_transfer",
        status: "requires_action",
        amount_cents: totals.grandTotalCents,
      });
    }

    // 7) Empty cart if cartId provided
    if (cartId) {
      await tx.delete(cartItems).where(eq(cartItems.cart_id, cartId));
      await tx.update(carts).set({ status: "converted" }).where(eq(carts.id, cartId));
    }

    return {
      orderId: order.id,
      grandTotalCents: totals.grandTotalCents,
      giftCardTotalCents: appliedGiftCardCents,
      paymentMethod,
      paymentStatus,
    };
  };

  if ("transaction" in executor && typeof executor.transaction === "function") {
    return await executor.transaction(runInTx);
  }
  return await runInTx(executor as CheckoutTx);
}
