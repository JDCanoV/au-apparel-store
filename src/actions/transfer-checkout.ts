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
import { getStoreSettings } from "@/lib/store-settings";
import { normalizeMobile } from "@/lib/whatsapp";

function createTransferCheckoutSchema(t: CheckoutMessages) {
  const contactFields = {
    customer_name: z.string().trim().min(1, t.validation.customerNameRequired),
    whatsapp: z
      .string()
      .trim()
      .transform((val, ctx) => {
        const normalized = normalizeMobile(val);
        if (!normalized) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t.validation.whatsappInvalid,
          });
          return z.NEVER;
        }
        return normalized;
      }),
  };

  return z.discriminatedUnion("delivery_method", [
    z.object({
      delivery_method: z.literal("shipping"),
      ...contactFields,
      line1: z.string().trim().min(1, t.validation.line1Required),
      suburb: z.string().trim().min(1, t.validation.suburbRequired),
      city: z.string().trim().min(1, t.validation.cityRequired),
      postcode: z.string().trim().regex(/^\d{4}$/, t.validation.postcodeAuRequired),
      shipping_method: z
        .enum(["standard", "express"], {
          message: t.validation.shippingMethodInvalid,
        })
        .default("standard"),
    }),
    z.object({
      delivery_method: z.literal("pickup"),
      ...contactFields,
    }),
  ]);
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

  const rawDeliveryMethod =
    String(formData.get("delivery_method") ?? "").trim() || "shipping";
  const rawShippingMethod = String(formData.get("shipping_method") ?? "").trim();

  const rawData = {
    delivery_method: rawDeliveryMethod,
    customer_name: String(formData.get("customer_name") ?? "").trim(),
    line1: String(formData.get("line1") ?? "").trim(),
    suburb: String(formData.get("suburb") ?? "").trim(),
    city: String(formData.get("city") ?? "").trim(),
    postcode: String(formData.get("postcode") ?? "").trim(),
    whatsapp: String(formData.get("whatsapp") ?? "").trim(),
    shipping_method: rawShippingMethod || undefined,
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

  if (input.delivery_method === "pickup") {
    const settings = await getStoreSettings();
    if (!settings?.pickup_address?.trim()) {
      return { error: t.errors.pickupUnavailable };
    }
  }

  let matchedZone: ReturnType<typeof resolveShippingZone> = null;
  if (input.delivery_method !== "pickup") {
    // Obtener zonas de envío activas y resolver para Australia (AU)
    const zones = await db
      .select()
      .from(shippingZones)
      .where(eq(shippingZones.is_active, true));

    matchedZone = resolveShippingZone(zones, "AU");
    if (!matchedZone) {
      return {
        error: t.errors.noShippingCoverage,
      };
    }

    const { expressAvailable } = shippingConfigFromZone(matchedZone);
    if (input.shipping_method === "express" && !expressAvailable) {
      return {
        error: t.errors.expressNotAvailable,
        fieldErrors: {
          shipping_method: t.errors.expressNotAvailable,
        },
      };
    }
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
    if (errorMsg.includes("EXPRESS_NOT_AVAILABLE")) {
      return {
        error: t.errors.expressNotAvailable,
        fieldErrors: {
          shipping_method: t.errors.expressNotAvailable,
        },
      };
    }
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
