"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import { parseAudToCents } from "@/lib/money-input";

export type ShippingZoneActionState = {
  error?: string | null;
  fieldErrors?: Record<string, string[] | undefined> | null;
  success?: boolean;
  message?: string | null;
} | null;

const baseZoneSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es requerido")
    .max(80, "El nombre no puede superar 80 caracteres"),
  countries: z.string().default(""),
  is_rest_of_world: z.boolean().default(false),
  standard_price: z
    .string()
    .trim()
    .min(1, "El monto estándar es requerido"),
  express_price: z.string().trim().optional().default(""),
  free_threshold_price: z.string().trim().optional().default(""),
  position: z.coerce.number().int("La posición debe ser un número entero").default(0),
  is_active: z.boolean().default(true),
});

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

function validateZoneInput(formData: FormData): {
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
  const parsed = baseZoneSchema.safeParse(extracted);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const [key, issues] of Object.entries(parsed.error.flatten().fieldErrors)) {
      if (issues && issues.length > 0) {
        fieldErrors[key] = issues;
      }
    }
    return {
      errors: {
        error: "Por favor corrige los errores del formulario",
        fieldErrors,
      },
    };
  }

  const fieldErrors: Record<string, string[]> = {};
  const parsedCountries = parseCountries(parsed.data.countries);

  for (const code of parsedCountries) {
    if (!/^[A-Z]{2}$/.test(code)) {
      fieldErrors.countries = [
        `El código "${code}" no es válido. Debe ser un código ISO-2 de 2 letras mayúsculas (ej. AU, NZ).`,
      ];
      break;
    }
  }

  if (!parsed.data.is_rest_of_world && parsedCountries.length === 0) {
    fieldErrors.countries = [
      "Una zona que no es Resto del mundo debe tener al menos un país.",
    ];
  }

  let standardCents = 0;
  try {
    standardCents = parseAudToCents(parsed.data.standard_price);
  } catch (err: unknown) {
    fieldErrors.standard_price = [
      err instanceof Error ? err.message : "Monto estándar en AUD inválido",
    ];
  }

  let expressCents: number | null = null;
  if (parsed.data.express_price !== "") {
    try {
      expressCents = parseAudToCents(parsed.data.express_price);
    } catch (err: unknown) {
      fieldErrors.express_price = [
        err instanceof Error ? err.message : "Monto express en AUD inválido",
      ];
    }
  }

  let freeThresholdCents: number | null = null;
  if (parsed.data.free_threshold_price !== "") {
    try {
      freeThresholdCents = parseAudToCents(parsed.data.free_threshold_price);
    } catch (err: unknown) {
      fieldErrors.free_threshold_price = [
        err instanceof Error ? err.message : "Monto de envío gratis en AUD inválido",
      ];
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      errors: {
        error: "Por favor corrige los errores del formulario",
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

  const validated = validateZoneInput(formData);
  if (validated.errors) {
    return validated.errors;
  }

  const { data } = validated;
  if (!data) {
    return { error: "Datos del formulario incompletos." };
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
      message: "Zona de envío creada exitosamente.",
    };
  } catch (err: unknown) {
    if (isRestOfWorldConflict(err)) {
      return {
        error:
          "Ya existe una zona configurada como Resto del mundo. Solo una zona puede ser Resto del mundo.",
        fieldErrors: {
          is_rest_of_world: [
            "Ya existe una zona configurada como Resto del mundo.",
          ],
        },
      };
    }

    console.error("Error creating shipping zone:", err);
    return {
      error: "No se pudo crear la zona de envío. Intenta nuevamente.",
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

  const id = String(formData.get("id") ?? "").trim();
  const idValidation = z.string().uuid("ID de zona inválido").safeParse(id);
  if (!idValidation.success) {
    return { error: idValidation.error.issues[0]?.message ?? "ID inválido" };
  }

  const validated = validateZoneInput(formData);
  if (validated.errors) {
    return validated.errors;
  }

  const { data } = validated;
  if (!data) {
    return { error: "Datos del formulario incompletos." };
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
      return { error: "La zona de envío no fue encontrada." };
    }

    revalidatePath("/admin/shipping");
    revalidatePath(`/admin/shipping/${id}`);
    revalidatePath("/cart");

    return {
      success: true,
      message: "Zona de envío actualizada exitosamente.",
    };
  } catch (err: unknown) {
    if (isRestOfWorldConflict(err)) {
      return {
        error:
          "Ya existe una zona configurada como Resto del mundo. Solo una zona puede ser Resto del mundo.",
        fieldErrors: {
          is_rest_of_world: [
            "Ya existe una zona configurada como Resto del mundo.",
          ],
        },
      };
    }

    console.error("Error updating shipping zone:", err);
    return {
      error: "No se pudo actualizar la zona de envío. Intenta nuevamente.",
    };
  }
}
