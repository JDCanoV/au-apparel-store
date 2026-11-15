"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { placeCheckoutOrder } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import {
  GiftCardError,
  getGiftCardByCode,
  giftCardAvailableCents,
  isGiftCardUsable,
  normalizeGiftCardCode,
} from "@/lib/gift-cards";
import { checkoutMessages, type CheckoutMessages } from "@/lib/i18n/messages/checkout";
import { format, getLocale } from "@/lib/i18n/server";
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

export type CheckGiftCardResult =
  | { success: true; code: string; balanceCents: number }
  | { success: false; error: string };

const checkGiftCardInputSchema = z.string().trim().min(1);

export async function checkGiftCardAction(
  rawCode: unknown,
): Promise<CheckGiftCardResult> {
  const locale = await getLocale();
  const t = checkoutMessages[locale];
  const genericError = t.giftCard.invalidOrEmpty;

  const parsed = checkGiftCardInputSchema.safeParse(rawCode);
  if (!parsed.success) {
    return { success: false, error: genericError };
  }

  const normalized = normalizeGiftCardCode(parsed.data);
  if (!normalized) {
    return { success: false, error: genericError };
  }

  try {
    const db = getDb();
    const card = await getGiftCardByCode(db, normalized);
    if (!card || !isGiftCardUsable(card)) {
      return { success: false, error: genericError };
    }

    const available = giftCardAvailableCents(card);
    if (available <= 0) {
      return { success: false, error: genericError };
    }

    return {
      success: true,
      code: card.code,
      balanceCents: available,
    };
  } catch {
    return { success: false, error: genericError };
  }
}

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

  const rawGiftCardCode = formData.get("gift_card_code")
    ? String(formData.get("gift_card_code")).trim()
    : null;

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

  const { expressAvailable } = shippingConfigFromZone(matchedZone);

  // Si express es null en la zona, rechazar express antes de calcular totales
  if (input.shipping_method === "express" && !expressAvailable) {
    return {
      error: t.errors.expressNotAvailable,
      fieldErrors: {
        shipping_method: t.errors.expressNotAvailable,
      },
    };
  }

  let orderId: string;

  try {
    const result = await placeCheckoutOrder({
      input,
      lines,
      shippingZone: matchedZone,
      cartId: cart.id,
      giftCardCode: rawGiftCardCode || null,
    });
    orderId = result.orderId;
  } catch (err: unknown) {
    if (err instanceof GiftCardError) {
      return {
        error: t.giftCard.invalidOrEmpty,
        fieldErrors: {
          gift_card_code: t.giftCard.invalidOrEmpty,
        },
      };
    }
    const cause = err instanceof Error ? err.cause : undefined;
    const errorMsg = `${err instanceof Error ? err.message : String(err)} ${cause instanceof Error ? cause.message : ""}`;
    if (errorMsg.includes("STOCK_INSUFICIENTE")) {
      return {
        error: t.errors.stockInsufficient,
      };
    }
    if (errorMsg.includes("GIFT_CARD")) {
      return {
        error: t.giftCard.invalidOrEmpty,
        fieldErrors: {
          gift_card_code: t.giftCard.invalidOrEmpty,
        },
      };
    }
    throw err;
  }

  // El carrito pasa a "converted": refrescar el contador del header.
  revalidatePath("/", "layout");
  redirect(`/order/${orderId}`);
}
