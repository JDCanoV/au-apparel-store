"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { getDb } from "@/lib/db";
import {
  cartItems,
  carts,
  orderAddresses,
  orderItems,
  orders,
  payments,
  shippingZones,
  stockReservations,
} from "@/lib/db/schema";
import { checkoutMessages, type CheckoutMessages } from "@/lib/i18n/messages/checkout";
import { format, getLocale } from "@/lib/i18n/server";
import { calcOrderTotals, gstFromInclusiveCents } from "@/lib/money";
import { resolveShippingZone, shippingConfigFromZone } from "@/lib/shipping";

const AU_STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"] as const;

function createTransferCheckoutSchema(t: CheckoutMessages) {
  return z
    .object({
      customer_name: z.string().trim().min(1, t.validation.customerNameRequired),
      email: z.string().trim().email(t.validation.emailInvalid),
      whatsapp: z
        .string()
        .trim()
        .regex(
          /^\+[1-9]\d{6,14}$/,
          t.validation.whatsappInvalid,
        ),
      country: z.string().trim().length(2, t.validation.countryIsoInvalid).toUpperCase(),
      first_name: z.string().trim().min(1, t.validation.firstNameRequired),
      last_name: z.string().trim().min(1, t.validation.lastNameRequired),
      line1: z.string().trim().min(1, t.validation.line1Required),
      line2: z.string().trim().optional(),
      suburb: z.string().trim().optional(),
      city: z.string().trim().optional(),
      state: z.string().trim().optional(),
      postcode: z.string().trim().optional(),
      shipping_method: z.enum(["standard", "express"], {
        message: t.validation.shippingMethodInvalid,
      }),
    })
    .superRefine((data, ctx) => {
      // suburb o city: al menos uno debe tener contenido
      if (!data.suburb && !data.city) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["suburb"],
          message: t.validation.suburbOrCityRequired,
        });
      }

      if (data.country === "AU") {
        const stateUpper = (data.state ?? "").trim().toUpperCase();
        if (!AU_STATES.includes(stateUpper as (typeof AU_STATES)[number])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["state"],
            message: format(t.validation.stateAuRequired, {
              states: AU_STATES.join(", "),
            }),
          });
        }
        if (!/^\d{4}$/.test((data.postcode ?? "").trim())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["postcode"],
            message: t.validation.postcodeAuRequired,
          });
        }
      }
    });
}

const baseSchema = createTransferCheckoutSchema(checkoutMessages.en);
export type TransferCheckoutInput = z.infer<typeof baseSchema>;

export type TransferCheckoutState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function placeTransferOrder(
  _prevState: TransferCheckoutState,
  formData: FormData,
): Promise<TransferCheckoutState> {
  const locale = await getLocale();
  const t = checkoutMessages[locale];
  const schema = createTransferCheckoutSchema(t);

  const rawData = {
    customer_name: String(formData.get("customer_name") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    whatsapp: String(formData.get("whatsapp") ?? "").trim(),
    country: String(formData.get("country") ?? "").trim(),
    first_name: String(formData.get("first_name") ?? "").trim(),
    last_name: String(formData.get("last_name") ?? "").trim(),
    line1: String(formData.get("line1") ?? "").trim(),
    line2: String(formData.get("line2") ?? "").trim() || undefined,
    suburb: String(formData.get("suburb") ?? "").trim() || undefined,
    city: String(formData.get("city") ?? "").trim() || undefined,
    state: String(formData.get("state") ?? "").trim() || undefined,
    postcode: String(formData.get("postcode") ?? "").trim() || undefined,
    shipping_method: String(formData.get("shipping_method") ?? "standard").trim(),
  };

  const parsed = schema.safeParse(rawData);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return {
      error: t.errors.formInvalid,
      fieldErrors,
    };
  }

  const input = parsed.data;
  const db = getDb();

  const cart = await getExistingCart();
  if (!cart) {
    return { error: t.errors.emptyCart };
  }

  const lines = await getCartDetailed(cart.id);
  if (lines.length === 0) {
    return { error: t.errors.emptyCart };
  }

  // Validación temprana de stock en aplicación
  for (const line of lines) {
    if (!line.trackInventory || line.allowBackorder) continue;
    const available = line.stockAvailable ?? 0;
    if (available < line.quantity) {
      return {
        error: format(t.errors.stockUnavailable, {
          product: line.productTitle,
          variant: line.variantTitle,
          count: available,
        }),
      };
    }
  }

  // Obtener zonas de envío activas y resolver para el país ingresado
  const zones = await db
    .select()
    .from(shippingZones)
    .where(eq(shippingZones.is_active, true));

  const matchedZone = resolveShippingZone(zones, input.country);
  if (!matchedZone) {
    return {
      error: t.errors.noShippingCoverage,
      fieldErrors: {
        country: t.errors.noShippingCoverage,
      },
    };
  }

  const { config: shippingConfig, expressAvailable } = shippingConfigFromZone(matchedZone);

  // Si express es null en la zona, rechazar express antes de calcular totales
  if (input.shipping_method === "express" && !expressAvailable) {
    return {
      error: t.errors.expressNotAvailable,
      fieldErrors: {
        shipping_method: t.errors.expressNotAvailable,
      },
    };
  }

  // Totales calculados exclusivamente en el servidor desde la DB
  const totals = calcOrderTotals(
    lines.map((l) => ({ unitPriceCents: l.unitPriceCents, quantity: l.quantity })),
    input.shipping_method,
    shippingConfig,
  );

  let orderId: string;

  try {
    orderId = await db.transaction(async (tx) => {
      // 1) Insertar orden pendiente
      const [order] = await tx
        .insert(orders)
        .values({
          email: input.email,
          customer_name: input.customer_name,
          phone: input.whatsapp,
          shipping_method: input.shipping_method,
          shipping_zone_id: matchedZone.id,
          payment_method: "bank_transfer",
          payment_status: "pending",
          fulfillment_status: "unfulfilled",
          subtotal_cents: totals.subtotalCents,
          discount_total_cents: totals.discountCents,
          shipping_total_cents: totals.shippingCents,
          gst_total_cents: totals.gstTotalCents,
          grand_total_cents: totals.grandTotalCents,
          placed_at: sql`now()`,
          expires_at: sql`now() + interval '24 hours'`,
        })
        .returning({ id: orders.id });

      // 2) Snapshots de ítems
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

      // 3) Dirección de envío
      const normalizedState =
        input.country === "AU"
          ? (input.state ?? "").toUpperCase()
          : input.state || null;
      const normalizedPostcode =
        input.country === "AU"
          ? input.postcode ?? null
          : input.postcode || null;

      await tx.insert(orderAddresses).values({
        order_id: order.id,
        kind: "shipping",
        first_name: input.first_name,
        last_name: input.last_name,
        line1: input.line1,
        line2: input.line2 || null,
        suburb: input.suburb || null,
        city: input.city || null,
        state: normalizedState,
        postcode: normalizedPostcode,
        country: input.country,
        phone: input.whatsapp,
      });

      // 4) Reservar stock atómicamente por 24 horas
      const reservationIds: string[] = [];
      for (const line of lines) {
        const rows = (await tx.execute(sql`
          select reserve_stock(
            ${line.variantId}::uuid,
            ${line.quantity}::int,
            now() + interval '24 hours',
            ${cart.id}::uuid,
            null
          ) as reservation_id
        `)) as unknown as Array<{ reservation_id: string }>;

        const reservationId = rows[0]?.reservation_id;
        if (!reservationId) {
          throw new Error("STOCK_INSUFICIENTE");
        }
        reservationIds.push(reservationId);
      }

      // Asignar order_id a las reservas
      await tx
        .update(stockReservations)
        .set({ order_id: order.id })
        .where(inArray(stockReservations.id, reservationIds));

      // 5) Insertar registro de pago por transferencia
      await tx.insert(payments).values({
        order_id: order.id,
        provider: "bank_transfer",
        method: "bank_transfer",
        status: "requires_action",
        amount_cents: totals.grandTotalCents,
      });

      // 6) Vaciar carrito y marcarlo como convertido
      await tx.delete(cartItems).where(eq(cartItems.cart_id, cart.id));
      await tx.update(carts).set({ status: "converted" }).where(eq(carts.id, cart.id));

      return order.id;
    });
  } catch (err: unknown) {
    // Drizzle wraps Postgres errors (DrizzleQueryError): the RAISE text lives in `cause`.
    const cause = err instanceof Error ? err.cause : undefined;
    const errorMsg = `${err instanceof Error ? err.message : String(err)} ${cause instanceof Error ? cause.message : ""}`;
    if (errorMsg.includes("STOCK_INSUFICIENTE")) {
      return {
        error: t.errors.stockInsufficient,
      };
    }
    throw err;
  }

  // El carrito pasa a "converted": refrescar el contador del header.
  revalidatePath("/", "layout");
  redirect(`/order/${orderId}`);
}
