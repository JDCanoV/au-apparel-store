"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  adjustVariantStock,
  CatalogError,
  createProduct,
  setProductStatus,
  setVariantStockOnHand,
  updateProduct,
  upsertVariant,
} from "@/lib/admin-catalog";
import { setProductCategories } from "@/lib/admin-categories";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import {
  adminCatalogMessages,
  type AdminCatalogMessages,
} from "@/lib/i18n/messages/admin-catalog";
import { getLocale } from "@/lib/i18n/server";

export type AdminCatalogActionState = {
  error?: string | null;
  success?: boolean;
} | null;

function translateCatalogError(
  err: CatalogError,
  t: AdminCatalogMessages,
): string {
  if (err.code && t.actions[err.code]) {
    return t.actions[err.code];
  }
  return err.message;
}

function getCreateProductSchema(t: AdminCatalogMessages) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, t.actions.titleRequired)
      .max(120, t.actions.titleTooLong),
    slug: z
      .string()
      .trim()
      .max(120, t.actions.slugTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
    description: z
      .string()
      .trim()
      .max(2000, t.actions.descriptionTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
  });
}

function getUpdateProductSchema(t: AdminCatalogMessages) {
  return z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    title: z
      .string()
      .trim()
      .min(1, t.actions.titleRequired)
      .max(120, t.actions.titleTooLong),
    slug: z
      .string()
      .trim()
      .max(120, t.actions.slugTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
    description: z
      .string()
      .trim()
      .max(2000, t.actions.descriptionTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => (val === undefined ? undefined : val)),
  });
}

function getUpdateProductAndCategoriesSchema(t: AdminCatalogMessages) {
  return z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    title: z
      .string()
      .trim()
      .min(1, t.actions.titleRequired)
      .max(120, t.actions.titleTooLong),
    description: z
      .string()
      .trim()
      .max(2000, t.actions.descriptionTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => (val === undefined ? undefined : val)),
    categoryIds: z.array(z.string().uuid(t.actions.invalidData)).default([]),
  });
}

function getUpdateProductSlugSchema(t: AdminCatalogMessages) {
  return z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    slug: z
      .string()
      .trim()
      .min(1, t.actions.slugTooLong)
      .max(120, t.actions.slugTooLong),
  });
}

function getSetProductStatusSchema(t: AdminCatalogMessages) {
  return z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    status: z.enum(["draft", "active", "archived"]),
  });
}

function getUpsertVariantSchema(t: AdminCatalogMessages) {
  return z
    .object({
      productId: z.string().uuid(t.actions.invalidProductId),
      variantId: z
        .string()
        .uuid(t.actions.invalidVariantId)
        .optional()
        .or(z.literal(""))
        .transform((val) => val || undefined),
      sku: z
        .string()
        .trim()
        .max(64, t.actions.skuTooLong)
        .optional()
        .or(z.literal(""))
        .transform((val) => val || undefined),
      title: z
        .string()
        .trim()
        .min(1, t.actions.titleRequired)
        .max(120, t.actions.titleTooLong),
      price: z
        .string()
        .trim()
        .min(1, t.actions.priceRequired)
        .refine((val) => parsePriceToCents(val) !== null, {
          message: t.actions.priceInvalid,
        })
        .transform((val) => parsePriceToCents(val)!),
      compareAtPrice: z
        .string()
        .trim()
        .optional()
        .or(z.literal(""))
        .transform((val) => val || undefined)
        .refine((val) => val === undefined || parsePriceToCents(val) !== null, {
          message: t.actions.compareAtPriceInvalid,
        })
        .transform((val) => (val ? parsePriceToCents(val) : null)),
      initialStock: z
        .string()
        .trim()
        .optional()
        .or(z.literal(""))
        .refine((val) => val === undefined || val === "" || /^\d+$/.test(val), {
          message: t.actions.targetStockInvalid,
        })
        .transform((val) => (val !== undefined && val !== "" ? Number.parseInt(val, 10) : 0)),
    })
    .refine(
      (data) => {
        if (data.compareAtPrice !== null && data.compareAtPrice !== undefined) {
          return data.compareAtPrice >= data.price;
        }
        return true;
      },
      {
        message: t.actions.compareAtPriceLte,
        path: ["compareAtPrice"],
      },
    );
}

function getAdjustStockSchema(t: AdminCatalogMessages) {
  return z
    .object({
      productId: z.string().uuid(t.actions.invalidProductId),
      variantId: z.string().uuid(t.actions.invalidVariantId),
      targetStock: z
        .string()
        .trim()
        .optional()
        .or(z.literal(""))
        .refine((val) => val === undefined || val === "" || /^\d+$/.test(val), {
          message: t.actions.targetStockInvalid,
        })
        .transform((val) => (val !== undefined && val !== "" ? Number.parseInt(val, 10) : undefined)),
      delta: z
        .string()
        .trim()
        .optional()
        .or(z.literal(""))
        .refine((val) => val === undefined || val === "" || /^-?\d+$/.test(val), {
          message: t.actions.deltaInteger,
        })
        .transform((val) => (val !== undefined && val !== "" ? Number.parseInt(val, 10) : undefined)),
      note: z
        .string()
        .trim()
        .max(200, t.actions.noteTooLong)
        .optional()
        .or(z.literal(""))
        .transform((val) => val || undefined),
    })
    .refine((data) => data.targetStock !== undefined || data.delta !== undefined, {
      message: t.actions.invalidData,
    });
}

/**
 * Server action para crear un nuevo producto.
 */
export async function createProductAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const parsed = getCreateProductSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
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
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.createProductGenericError,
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
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const parsed = getUpdateProductSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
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
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.updateProductGenericError,
    };
  }
}

/**
 * Server action para actualizar nombre, descripción y categorías en un solo guardado.
 */
export async function updateProductAndCategoriesAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const productId = formData.get("productId");
  const title = formData.get("title");
  const description = formData.get("description");
  const rawCategoryIds = formData.getAll("categoryIds");

  const parsed = getUpdateProductAndCategoriesSchema(t).safeParse({
    productId,
    title,
    description,
    categoryIds: rawCategoryIds,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await updateProduct(db, {
      productId: parsed.data.productId,
      title: parsed.data.title,
      description: parsed.data.description,
    });

    await setProductCategories(db, {
      productId: parsed.data.productId,
      categoryIds: parsed.data.categoryIds,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.updateProductGenericError,
    };
  }
}

/**
 * Server action para actualizar el slug del producto desde Opciones avanzadas.
 */
export async function updateProductSlugAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const parsed = getUpdateProductSlugSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await updateProduct(db, {
      productId: parsed.data.productId,
      slug: parsed.data.slug,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.updateProductGenericError,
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
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const parsed = getSetProductStatusSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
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
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.setStatusGenericError,
    };
  }
}

/**
 * Server action para crear o actualizar una variante/talla.
 */
export async function upsertVariantAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  const user = await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const parsed = getUpsertVariantSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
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
      initialStock: parsed.data.initialStock,
      adminId: user.id,
    });

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.upsertVariantGenericError,
    };
  }
}

/**
 * Server action para ajustar el stock de una variante fijando las unidades actuales.
 */
export async function adjustStockAction(
  _prevState: AdminCatalogActionState,
  formData: FormData,
): Promise<AdminCatalogActionState> {
  const user = await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const parsed = getAdjustStockSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    if (parsed.data.targetStock !== undefined) {
      await setVariantStockOnHand(db, {
        variantId: parsed.data.variantId,
        targetStockOnHand: parsed.data.targetStock,
        adminId: user.id,
        note: parsed.data.note,
      });
    } else if (parsed.data.delta !== undefined) {
      await adjustVariantStock(db, {
        variantId: parsed.data.variantId,
        delta: parsed.data.delta,
        adminId: user.id,
        note: parsed.data.note,
      });
    }

    revalidatePath("/admin/products");
    revalidatePath(`/admin/products/${parsed.data.productId}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      return { error: translateCatalogError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.adjustStockGenericError,
    };
  }
}
