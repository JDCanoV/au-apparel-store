"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  CategoryError,
  createCategory,
  deleteCategory,
  setProductCategories,
  updateCategory,
} from "@/lib/admin-categories";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import {
  adminCategoriesMessages,
  type AdminCategoriesMessages,
} from "@/lib/i18n/messages/admin-categories";
import { getLocale } from "@/lib/i18n/server";

export type AdminCategoryActionState = {
  error?: string | null;
  success?: boolean;
} | null;

function translateCategoryError(
  err: CategoryError,
  t: AdminCategoriesMessages,
): string {
  if (err.code && t.actions[err.code]) {
    return t.actions[err.code];
  }
  return err.message;
}

function getCreateCategorySchema(t: AdminCategoriesMessages) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t.actions.nameRequired)
      .max(60, t.actions.nameTooLong),
    nameEs: z
      .string()
      .trim()
      .max(60, t.actions.nameEsTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
    slug: z
      .string()
      .trim()
      .max(60, t.actions.slugTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
  });
}

function getUpdateCategorySchema(t: AdminCategoriesMessages) {
  return z.object({
    categoryId: z.string().uuid(t.actions.invalidCategoryId),
    name: z
      .string()
      .trim()
      .min(1, t.actions.nameRequired)
      .max(60, t.actions.nameTooLong)
      .optional(),
    nameEs: z
      .string()
      .trim()
      .max(60, t.actions.nameEsTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => (val === undefined ? undefined : val || null)),
    slug: z
      .string()
      .trim()
      .max(60, t.actions.slugTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => val || undefined),
    isActive: z
      .preprocess((val) => {
        if (typeof val === "string") {
          if (val === "true" || val === "1" || val === "on") return true;
          if (val === "false" || val === "0") return false;
        }
        return val;
      }, z.boolean())
      .optional(),
  });
}

function getToggleCategoryActiveSchema(t: AdminCategoriesMessages) {
  return z.object({
    categoryId: z.string().uuid(t.actions.invalidCategoryId),
    isActive: z.preprocess((val) => {
      if (typeof val === "string") {
        if (val === "true" || val === "1" || val === "on") return true;
        if (val === "false" || val === "0") return false;
      }
      return Boolean(val);
    }, z.boolean()),
  });
}

function getDeleteCategorySchema(t: AdminCategoriesMessages) {
  return z.object({
    categoryId: z.string().uuid(t.actions.invalidCategoryId),
  });
}

function getSetProductCategoriesSchema(t: AdminCategoriesMessages) {
  return z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    categoryIds: z.array(z.string().uuid(t.actions.invalidCategoryId)),
  });
}

function revalidateCategoryPaths(productId?: string) {
  revalidatePath("/admin/categories");
  revalidatePath("/admin/products");
  if (productId) {
    revalidatePath(`/admin/products/${productId}`);
  }
  revalidatePath("/shop");
  revalidatePath("/");
}

/**
 * Server action to create a new category.
 */
export async function createCategoryAction(
  _prevState: AdminCategoryActionState,
  formData: FormData,
): Promise<AdminCategoryActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];

  const parsed = getCreateCategorySchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await createCategory(db, {
      name: parsed.data.name,
      nameEs: parsed.data.nameEs,
      slug: parsed.data.slug,
    });

    revalidateCategoryPaths();
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CategoryError) {
      return { error: translateCategoryError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.createGenericError,
    };
  }
}

/**
 * Server action to update an existing category.
 */
export async function updateCategoryAction(
  _prevState: AdminCategoryActionState,
  formData: FormData,
): Promise<AdminCategoryActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];

  const parsed = getUpdateCategorySchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await updateCategory(db, {
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      nameEs: parsed.data.nameEs,
      slug: parsed.data.slug,
      isActive: parsed.data.isActive,
    });

    revalidateCategoryPaths();
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CategoryError) {
      return { error: translateCategoryError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.updateGenericError,
    };
  }
}

/**
 * Server action to toggle active status of a category.
 */
export async function toggleCategoryActiveAction(
  _prevState: AdminCategoryActionState,
  formData: FormData,
): Promise<AdminCategoryActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];

  const parsed = getToggleCategoryActiveSchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await updateCategory(db, {
      categoryId: parsed.data.categoryId,
      isActive: parsed.data.isActive,
    });

    revalidateCategoryPaths();
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CategoryError) {
      return { error: translateCategoryError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.updateGenericError,
    };
  }
}

/**
 * Server action to delete a category.
 */
export async function deleteCategoryAction(
  _prevState: AdminCategoryActionState,
  formData: FormData,
): Promise<AdminCategoryActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];

  const parsed = getDeleteCategorySchema(t).safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await deleteCategory(db, {
      categoryId: parsed.data.categoryId,
    });

    revalidateCategoryPaths();
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CategoryError) {
      return { error: translateCategoryError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.deleteGenericError,
    };
  }
}

/**
 * Server action to set assigned categories for a product.
 */
export async function setProductCategoriesAction(
  _prevState: AdminCategoryActionState,
  formData: FormData,
): Promise<AdminCategoryActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];

  const productId = formData.get("productId");
  const rawCategoryIds = formData.getAll("categoryIds");

  const parsed = getSetProductCategoriesSchema(t).safeParse({
    productId,
    categoryIds: rawCategoryIds,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();
    await setProductCategories(db, {
      productId: parsed.data.productId,
      categoryIds: parsed.data.categoryIds,
    });

    revalidateCategoryPaths(parsed.data.productId);
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CategoryError) {
      return { error: translateCategoryError(err, t) };
    }
    console.error(err);
    return {
      error: t.actions.setProductCategoriesGenericError,
    };
  }
}
