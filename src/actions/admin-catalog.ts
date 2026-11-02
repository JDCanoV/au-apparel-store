"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  adjustVariantStock,
  CatalogError,
  createProduct,
  setProductStatus,
  updateProduct,
  upsertVariant,
} from "@/lib/admin-catalog";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";

export type AdminCatalogActionState = {
  error?: string | null;
  success?: boolean;
} | null;

const createProductSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "El título es obligatorio")
    .max(120, "El título no puede superar 120 caracteres"),
  slug: z
    .string()
    .trim()
    .max(120, "El slug no puede superar 120 caracteres")
    .optional()
    .or(z.literal(""))
    .transform((val) => val || undefined),
  description: z
    .string()
    .trim()
    .max(2000, "La descripción no puede superar 2000 caracteres")
    .optional()
    .or(z.literal(""))
    .transform((val) => val || undefined),
});

const updateProductSchema = z.object({
  productId: z.string().uuid("ID de producto inválido"),
  title: z
    .string()
    .trim()
    .min(1, "El título es obligatorio")
    .max(120, "El título no puede superar 120 caracteres"),
  slug: z
    .string()
    .trim()
    .max(120, "El slug no puede superar 120 caracteres")
    .optional()
    .or(z.literal(""))
    .transform((val) => val || undefined),
  description: z
    .string()
    .trim()
    .max(2000, "La descripción no puede superar 2000 caracteres")
    .optional()
    .or(z.literal(""))
    .transform((val) => (val === undefined ? undefined : val)),
});

const setProductStatusSchema = z.object({
  productId: z.string().uuid("ID de producto inválido"),
  status: z.enum(["draft", "active", "archived"]),
});

const upsertVariantSchema = z
  .object({
    productId: z.string().uuid("ID de producto inválido"),
    variantId: z
      .string()
      .uuid("ID de variante inválido")
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
    sku: z
      .string()
      .trim()
      .min(1, "El SKU es obligatorio")
      .max(64, "El SKU no puede superar 64 caracteres"),
    title: z
      .string()
      .trim()
      .min(1, "El título es obligatorio")
      .max(120, "El título no puede superar 120 caracteres"),
    price: z
      .string()
      .trim()
      .min(1, "El precio es obligatorio")
      .refine((val) => parsePriceToCents(val) !== null, {
        message: "El precio debe ser un número válido (ej: 29.90)",
      })
      .transform((val) => parsePriceToCents(val)!),
    compareAtPrice: z
      .string()
      .trim()
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined)
      .refine((val) => val === undefined || parsePriceToCents(val) !== null, {
        message: "El precio de comparación debe ser un número válido (ej: 39.90)",
      })
      .transform((val) => (val ? parsePriceToCents(val) : null)),
  })
  .refine(
    (data) => {
      if (data.compareAtPrice !== null && data.compareAtPrice !== undefined) {
        return data.compareAtPrice >= data.price;
      }
      return true;
    },
    {
      message: "El precio de comparación debe ser mayor o igual al precio",
      path: ["compareAtPrice"],
    },
  );

const adjustStockSchema = z.object({
  productId: z.string().uuid("ID de producto inválido"),
  variantId: z.string().uuid("ID de variante inválido"),
  delta: z
    .string()
    .trim()
    .refine((val) => /^-?\d+$/.test(val), {
      message: "El ajuste debe ser un número entero",
    })
    .transform((val) => Number.parseInt(val, 10))
    .refine((val) => val !== 0, {
      message: "El ajuste de stock debe ser un número entero distinto de 0",
    }),
  note: z
    .string()
    .trim()
    .max(200, "La nota no puede superar 200 caracteres")
    .optional()
    .or(z.literal(""))
    .transform((val) => val || undefined),
});

/**
 * Server action para crear un nuevo producto.
 */
export async function createProductAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();

  const parsed = createProductSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  let createdId: string;

  try {
    const db = getDb();
    const product = await createProduct(db, {
      title: parsed.data.title,
      slug: parsed.data.slug,
      description: parsed.data.description,
    });

    createdId = product.id;

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${createdId}`);
    revalidatePath("/shop");
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo crear el producto. Intenta de nuevo.",
    };
  }

  redirect(`/admin/products/${createdId}`);
}

/**
 * Server action para actualizar los datos básicos de un producto.
 */
export async function updateProductAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();

  const parsed = updateProductSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  try {
    const db = getDb();
    await updateProduct(db, {
      productId: parsed.data.productId,
      title: parsed.data.title,
      slug: parsed.data.slug,
      description: parsed.data.description,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo actualizar el producto. Intenta de nuevo.",
    };
  }
}

/**
 * Server action para cambiar el estado de un producto (draft | active | archived).
 */
export async function setProductStatusAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();

  const parsed = setProductStatusSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  try {
    const db = getDb();
    await setProductStatus(db, {
      productId: parsed.data.productId,
      status: parsed.data.status,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo cambiar el estado del producto. Intenta de nuevo.",
    };
  }
}

/**
 * Server action para crear o actualizar una variante.
 */
export async function upsertVariantAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();

  const parsed = upsertVariantSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  try {
    const db = getDb();
    await upsertVariant(db, {
      productId: parsed.data.productId,
      variantId: parsed.data.variantId,
      sku: parsed.data.sku,
      title: parsed.data.title,
      priceCents: parsed.data.price,
      compareAtPriceCents: parsed.data.compareAtPrice,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo guardar la variante. Intenta de nuevo.",
    };
  }
}

/**
 * Server action para ajustar el stock de una variante.
 */
export async function adjustStockAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  const user = await requireAdmin();

  const parsed = adjustStockSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  try {
    const db = getDb();
    await adjustVariantStock(db, {
      variantId: parsed.data.variantId,
      delta: parsed.data.delta,
      adminId: user.id,
      note: parsed.data.note,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo ajustar el stock. Intenta de nuevo.",
    };
  }
}
