"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { productImages } from "@/lib/db/schema";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import { CatalogError } from "@/lib/admin-catalog";
import { createFullProduct } from "@/lib/admin-product-new";
import { format } from "@/lib/i18n/format";
import {
  adminProductNewMessages,
  type AdminProductNewMessages,
} from "@/lib/i18n/messages/admin-product-new";
import { getLocale } from "@/lib/i18n/server";
import { buildImagePath, validateImageFile } from "@/lib/product-images";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type CreateProductActionState = {
  error?: string | null;
  warning?: string | null;
  productId?: string;
} | null;

function getCreateProductSchema(t: AdminProductNewMessages) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(1, t.errors.nameRequired)
        .max(120, t.errors.nameTooLong),
      description: z
        .string()
        .trim()
        .optional()
        .or(z.literal(""))
        .transform((val) => (val ? val : null)),
      price: z
        .string()
        .trim()
        .min(1, t.errors.priceRequired)
        .refine((val) => parsePriceToCents(val) !== null, {
          message: t.errors.priceInvalid,
        })
        .transform((val) => parsePriceToCents(val)!),
      compareAtPrice: z
        .string()
        .trim()
        .optional()
        .or(z.literal(""))
        .transform((val) => (val ? val : undefined))
        .refine((val) => val === undefined || parsePriceToCents(val) !== null, {
          message: t.errors.compareAtPriceInvalid,
        })
        .transform((val) => (val ? parsePriceToCents(val) : null)),
      sizes: z
        .array(
          z.object({
            size: z.string().trim().min(1, t.errors.sizeRequired),
            quantity: z.coerce
              .number()
              .int(t.errors.quantityInvalid)
              .min(0, t.errors.quantityInvalid)
              .max(9999, t.errors.quantityInvalid),
          }),
        )
        .min(1, t.errors.atLeastOneSize)
        .refine(
          (items) => {
            const names = items.map((i) => i.size.trim().toLowerCase());
            return new Set(names).size === names.length;
          },
          {
            message: t.errors.duplicateSizes,
          },
        ),
      categoryIds: z.array(z.string().uuid()).default([]),
      status: z.enum(["active", "draft"]).default("active"),
    })
    .refine(
      (data) => {
        if (data.compareAtPrice !== null && data.compareAtPrice !== undefined) {
          return data.compareAtPrice > data.price;
        }
        return true;
      },
      {
        message: t.errors.compareAtPriceLower,
        path: ["compareAtPrice"],
      },
    );
}

function parseSizesFromFormData(formData: FormData): unknown {
  const sizesJson = formData.get("sizes");
  if (typeof sizesJson === "string" && sizesJson.trim().length > 0) {
    try {
      return JSON.parse(sizesJson);
    } catch {
      // Si falla JSON.parse, intentamos fallback con entradas individuales
    }
  }

  const sizeNames = formData.getAll("size");
  const quantities = formData.getAll("quantity");
  if (sizeNames.length > 0) {
    return sizeNames.map((name, i) => ({
      size: name,
      quantity: quantities[i] ?? 0,
    }));
  }

  return [];
}

export async function createProductAction(
  _prevState: CreateProductActionState,
  formData: FormData,
): Promise<CreateProductActionState> {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminProductNewMessages[locale];

  const rawSizes = parseSizesFromFormData(formData);
  const rawCategories = formData.getAll("categoryIds").map(String).filter(Boolean);

  const rawData = {
    title: formData.get("title"),
    description: formData.get("description"),
    price: formData.get("price"),
    compareAtPrice: formData.get("compareAtPrice"),
    sizes: rawSizes,
    categoryIds: rawCategories,
    status: formData.get("status") ?? "active",
  };

  const schema = getCreateProductSchema(t);
  const parsed = schema.safeParse(rawData);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.errors.generic,
    };
  }

  const db = getDb();
  let createdProductId: string;

  try {
    const result = await createFullProduct(db, {
      title: parsed.data.title,
      description: parsed.data.description,
      priceCents: parsed.data.price,
      compareAtPriceCents: parsed.data.compareAtPrice,
      sizes: parsed.data.sizes,
      categoryIds: parsed.data.categoryIds,
      status: parsed.data.status,
      adminId: admin.id,
    });
    createdProductId = result.product.id;
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      if (err.code === "TITLE_REQUIRED") return { error: t.errors.nameRequired };
      if (err.code === "PRICE_INVALID") return { error: t.errors.priceInvalid };
      if (err.code === "COMPARE_AT_PRICE_LOWER") return { error: t.errors.compareAtPriceLower };
      if (err.code === "COMPARE_AT_PRICE_INVALID") return { error: t.errors.compareAtPriceInvalid };
      if (err.code === "VARIANT_TITLE_REQUIRED") return { error: t.errors.sizeRequired };
      if (err.code === "STOCK_ADJUSTMENT_INVALID") return { error: t.errors.quantityInvalid };
      if (err.code === "STATUS_INVALID") return { error: t.errors.statusInvalid };
      return { error: err.message };
    }
    console.error("Error creating full product:", err);
    return { error: t.errors.generic };
  }

  // Foto de portada (opcional, 1 archivo)
  let imageWarning: string | null = null;
  const rawFile = formData.get("coverImage");

  if (rawFile && rawFile instanceof File && rawFile.size > 0) {
    const fileError = validateImageFile({
      type: rawFile.type,
      size: rawFile.size,
    });

    if (fileError) {
      if (fileError === "SIZE_EXCEEDED") {
        imageWarning = format(t.warnings.imageUploadFailed, {
          error: t.errors.imageSizeExceeded,
        });
      } else if (fileError === "UNSUPPORTED_TYPE") {
        imageWarning = format(t.warnings.imageUploadFailed, {
          error: t.errors.imageUnsupportedType,
        });
      } else {
        imageWarning = format(t.warnings.imageUploadFailed, {
          error: t.errors.imageInvalid,
        });
      }
    } else {
      try {
        const storagePath = buildImagePath(createdProductId, rawFile.type);
        const supabaseAdmin = getSupabaseAdmin();

        const { error: uploadError } = await supabaseAdmin.storage
          .from("product-images")
          .upload(storagePath, rawFile, {
            contentType: rawFile.type,
            upsert: false,
          });

        if (uploadError) {
          console.error("Cover image upload error:", uploadError);
          imageWarning = format(t.warnings.imageUploadFailed, {
            error: uploadError.message,
          });
        } else {
          await db.insert(productImages).values({
            product_id: createdProductId,
            storage_path: storagePath,
            alt_text: parsed.data.title,
            position: 0,
          });
        }
      } catch (uploadEx: unknown) {
        console.error("Cover image upload exception:", uploadEx);
        imageWarning = format(t.warnings.imageUploadFailed, {
          error: uploadEx instanceof Error ? uploadEx.message : String(uploadEx),
        });
      }
    }
  }

  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/");

  if (imageWarning) {
    return {
      warning: imageWarning,
      productId: createdProductId,
    };
  }

  redirect(`/admin/products/${createdProductId}`);
}
