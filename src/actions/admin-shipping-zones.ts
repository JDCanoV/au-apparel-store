"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import {
  adminShippingMessages,
  type AdminShippingMessages,
} from "@/lib/i18n/messages/admin-shipping";
import { format, getLocale } from "@/lib/i18n/server";
import { MoneyInputError, parseAudToCents } from "@/lib/money-input";

export type ShippingZoneActionState = {
  error?: string | null;
  fieldErrors?: Record<string, string[] | undefined> | null;
  success?: boolean;
  message?: string | null;
} | null;

function getBaseZoneSchema(t: AdminShippingMessages) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t.actions.nameRequired)
      .max(80, t.actions.nameTooLong),
    countries: z.string().default(""),
    is_rest_of_world: z.boolean().default(false),
    standard_price: z
      .string()
      .trim()
      .min(1, t.actions.standardRequired),
    express_price: z.string().trim().optional().default(""),
    free_threshold_price: z.string().trim().optional().default(""),
    position: z.coerce.number().int(t.actions.positionInteger).default(0),
    is_active: z.boolean().default(true),
  });
}

function parseCountries(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  const items = raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  return Array.from(new Set(items));
}

function extractFormData(formData: FormData) {
  const isRestOfWorld =
    formData.get("is_rest_of_world") === "on" ||
    formData.get("is_rest_of_world") === "true";
  const isActive =
    formData.get("is_active") === "on" ||
    formData.get("is_active") === "true";

  return {
    name: String(formData.get("name") ?? ""),
    countries: String(formData.get("countries") ?? ""),
    is_rest_of_world: isRestOfWorld,
    standard_price: String(formData.get("standard_price") ?? ""),
    express_price: String(formData.get("express_price") ?? ""),
    free_threshold_price: String(formData.get("free_threshold_price") ?? ""),
    position: formData.get("position") ?? "0",
    is_active: isActive,
  };
}

function isRestOfWorldConflict(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as Record<string, unknown>;
  const cause = anyErr.cause as Record<string, unknown> | undefined;

  const text = [
    anyErr.message,
    anyErr.detail,
    anyErr.constraint,
    cause?.message,
    cause?.detail,
    cause?.constraint,
    cause?.constraint_name,
    String(err),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    text.includes("shipping_zones_rest_of_world_idx") ||
    (text.includes("rest_of_world") && text.includes("23505"))
  );
}

function translateMoneyError(
  err: unknown,
  fallbackMsg: string,
  t: AdminShippingMessages,
): string {
  if (err instanceof MoneyInputError) {
    if (err.code === "EMPTY") return t.actions.moneyEmpty;
    if (err.code === "INVALID_FORMAT") return t.actions.moneyInvalidFormat;
    if (err.code === "TOO_LARGE") return t.actions.moneyTooLarge;
  }
  return err instanceof Error ? err.message : fallbackMsg;
}

function validateZoneInput(
  formData: FormData,
  t: AdminShippingMessages,
): {
  data?: {
    name: string;
    countries: string[];
    is_rest_of_world: boolean;
    standard_cents: number;
    express_cents: number | null;
    free_threshold_cents: number | null;
    is_active: boolean;
    position: number;
  };
  errors?: {
    error: string;
    fieldErrors: Record<string, string[]>;
  };
} {
  const extracted = extractFormData(formData);
  const parsed = getBaseZoneSchema(t).safeParse(extracted);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const [key, issues] of Object.entries(parsed.error.flatten().fieldErrors)) {
      if (issues && issues.length > 0) {
        fieldErrors[key] = issues;
      }
    }
    return {
      errors: {
        error: t.actions.fixFormErrors,
        fieldErrors,
      },
    };
  }

  const fieldErrors: Record<string, string[]> = {};
  const parsedCountries = parseCountries(parsed.data.countries);

  for (const code of parsedCountries) {
    if (!/^[A-Z]{2}$/.test(code)) {
      fieldErrors.countries = [
        format(t.actions.invalidCountryCode, { code }),
      ];
      break;
    }
  }

  if (!parsed.data.is_rest_of_world && parsedCountries.length === 0) {
    fieldErrors.countries = [t.actions.countryRequiredIfNotRest];
  }

  let standardCents = 0;
  try {
    standardCents = parseAudToCents(parsed.data.standard_price);
  } catch (err: unknown) {
    fieldErrors.standard_price = [
      translateMoneyError(err, t.actions.standardPriceInvalid, t),
    ];
  }

  let expressCents: number | null = null;
  if (parsed.data.express_price !== "") {
    try {
      expressCents = parseAudToCents(parsed.data.express_price);
    } catch (err: unknown) {
      fieldErrors.express_price = [
        translateMoneyError(err, t.actions.expressPriceInvalid, t),
      ];
    }
  }

  let freeThresholdCents: number | null = null;
  if (parsed.data.free_threshold_price !== "") {
    try {
      freeThresholdCents = parseAudToCents(parsed.data.free_threshold_price);
    } catch (err: unknown) {
      fieldErrors.free_threshold_price = [
        translateMoneyError(err, t.actions.freeThresholdInvalid, t),
      ];
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      errors: {
        error: t.actions.fixFormErrors,
        fieldErrors,
      },
    };
  }

  return {
    data: {
      name: parsed.data.name,
      countries: parsedCountries,
      is_rest_of_world: parsed.data.is_rest_of_world,
      standard_cents: standardCents,
      express_cents: expressCents,
      free_threshold_cents: freeThresholdCents,
      is_active: parsed.data.is_active,
      position: parsed.data.position,
    },
  };
}

/**
 * Server action para crear una nueva zona de envío.
 * Requiere admin primero, valida datos con Zod y guarda en Postgres.
 */
export async function createZoneAction(
  _prevState: ShippingZoneActionState,
  formData: FormData,
): Promise<ShippingZoneActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminShippingMessages[locale];

  const validated = validateZoneInput(formData, t);
  if (validated.errors) {
    return validated.errors;
  }

  const { data } = validated;
  if (!data) {
    return { error: t.actions.incompleteData };
  }

  try {
    const db = getDb();
    await db.insert(shippingZones).values({
      name: data.name,
      countries: data.countries,
      is_rest_of_world: data.is_rest_of_world,
      standard_cents: data.standard_cents,
      express_cents: data.express_cents,
      free_threshold_cents: data.free_threshold_cents,
      is_active: data.is_active,
      position: data.position,
    });

    revalidatePath("/admin/shipping");
    revalidatePath("/cart");

    return {
      success: true,
      message: t.actions.createdSuccess,
    };
  } catch (err: unknown) {
    if (isRestOfWorldConflict(err)) {
      return {
        error: t.actions.restOfWorldConflict,
        fieldErrors: {
          is_rest_of_world: [t.actions.restOfWorldConflict],
        },
      };
    }

    console.error("Error creating shipping zone:", err);
    return {
      error: t.actions.createError,
    };
  }
}

/**
 * Server action para actualizar una zona de envío existente.
 * Requiere admin primero, valida datos con Zod y actualiza en Postgres.
 */
export async function updateZoneAction(
  _prevState: ShippingZoneActionState,
  formData: FormData,
): Promise<ShippingZoneActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminShippingMessages[locale];

  const id = String(formData.get("id") ?? "").trim();
  const idValidation = z.string().uuid(t.actions.invalidZoneId).safeParse(id);
  if (!idValidation.success) {
    return { error: idValidation.error.issues[0]?.message ?? t.actions.invalidZoneId };
  }

  const validated = validateZoneInput(formData, t);
  if (validated.errors) {
    return validated.errors;
  }

  const { data } = validated;
  if (!data) {
    return { error: t.actions.incompleteData };
  }

  try {
    const db = getDb();
    const result = await db
      .update(shippingZones)
      .set({
        name: data.name,
        countries: data.countries,
        is_rest_of_world: data.is_rest_of_world,
        standard_cents: data.standard_cents,
        express_cents: data.express_cents,
        free_threshold_cents: data.free_threshold_cents,
        is_active: data.is_active,
        position: data.position,
        updated_at: new Date(),
      })
      .where(eq(shippingZones.id, id))
      .returning();

    if (result.length === 0) {
      return { error: t.actions.zoneNotFound };
    }

    revalidatePath("/admin/shipping");
    revalidatePath(`/admin/shipping/${id}`);
    revalidatePath("/cart");

    return {
      success: true,
      message: t.actions.updatedSuccess,
    };
  } catch (err: unknown) {
    if (isRestOfWorldConflict(err)) {
      return {
        error: t.actions.restOfWorldConflict,
        fieldErrors: {
          is_rest_of_world: [t.actions.restOfWorldConflict],
        },
      };
    }

    console.error("Error updating shipping zone:", err);
    return {
      error: t.actions.updateError,
    };
  }
}
