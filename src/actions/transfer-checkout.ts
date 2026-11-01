"use server";

import { redirect } from "next/navigation";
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
import { calcOrderTotals, gstFromInclusiveCents } from "@/lib/money";
import { resolveShippingZone, shippingConfigFromZone } from "@/lib/shipping";

const AU_STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"] as const;

const transferCheckoutSchema = z
  .object({
    customer_name: z.string().trim().min(1, "Ingresá tu nombre completo"),
    email: z.string().trim().email("Ingresá un email válido"),
    whatsapp: z
      .string()
      .trim()
      .regex(
        /^\+[1-9]\d{6,14}$/,
        "Ingresá un número de WhatsApp válido en formato E.164 (ej: +61412345678)",
      ),
    country: z.string().trim().length(2, "El código de país debe ser ISO-2").toUpperCase(),
    first_name: z.string().trim().min(1, "Ingresá tu nombre"),
    last_name: z.string().trim().min(1, "Ingresá tu apellido"),
    line1: z.string().trim().min(1, "Ingresá la dirección"),
    line2: z.string().trim().optional(),
    suburb: z.string().trim().optional(),
    city: z.string().trim().optional(),
    state: z.string().trim().optional(),
    postcode: z.string().trim().optional(),
    shipping_method: z.enum(["standard", "express"], {
      message: "Seleccioná un método de envío válido",
    }),
  })
  .superRefine((data, ctx) => {
    // suburb o city: al menos uno debe tener contenido
    if (!data.suburb && !data.city) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["suburb"],
        message: "Ingresá tu suburbio o ciudad",
      });
    }

    if (data.country === "AU") {
      const stateUpper = (data.state ?? "").trim().toUpperCase();
      if (!AU_STATES.includes(stateUpper as (typeof AU_STATES)[number])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["state"],
          message: `El estado para Australia es obligatorio y debe ser uno de: ${AU_STATES.join(", ")}`,
        });
      }
      if (!/^\d{4}$/.test((data.postcode ?? "").trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["postcode"],
          message: "El código postal para Australia es obligatorio y debe tener 4 dígitos",
        });
      }
    }
  });

export type TransferCheckoutInput = z.infer<typeof transferCheckoutSchema>;

export type TransferCheckoutState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function placeTransferOrder(
  prevState: TransferCheckoutState,
  formData: FormData,
): Promise<TransferCheckoutState>;
export async function placeTransferOrder(
  prevStateOrFormData: TransferCheckoutState | FormData,
  formDataOrUndefined?: FormData,
): Promise<TransferCheckoutState> {
  const formData =
    formDataOrUndefined instanceof FormData
      ? formDataOrUndefined
      : prevStateOrFormData instanceof FormData
        ? prevStateOrFormData
        : new FormData();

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

  const parsed = transferCheckoutSchema.safeParse(rawData);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return {
      error: "Por favor revisá los datos ingresados en el formulario.",
      fieldErrors,
    };
  }

  const input = parsed.data;
  const db = getDb();

  const cart = await getExistingCart();
  if (!cart) {
    return { error: "Tu carrito está vacío." };
  }

  const lines = await getCartDetailed(cart.id);
  if (lines.length === 0) {
    return { error: "Tu carrito está vacío." };
  }

  // Validación temprana de stock en aplicación
  for (const line of lines) {
    if (!line.trackInventory || line.allowBackorder) continue;
    const available = line.stockAvailable ?? 0;
    if (available < line.quantity) {
      return {
        error: `Sin stock suficiente de ${line.productTitle} (${line.variantTitle}). Disponible: ${available}.`,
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
      error: "No hay cobertura de envío para el país seleccionado.",
      fieldErrors: {
        country: "No hay cobertura de envío para el país seleccionado.",
      },
    };
  }

  const { config: shippingConfig, expressAvailable } = shippingConfigFromZone(matchedZone);

  // Si express es null en la zona, rechazar express antes de calcular totales
  if (input.shipping_method === "express" && !expressAvailable) {
    return {
      error: "El envío Express no está disponible para este destino.",
      fieldErrors: {
        shipping_method: "El envío Express no está disponible para este destino.",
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
        error:
          "Sin stock suficiente para completar la compra. Actualizá el carrito e intentá de nuevo.",
      };
    }
    throw err;
  }

  redirect(`/order/${orderId}`);
}
