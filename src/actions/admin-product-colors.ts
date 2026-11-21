"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { CatalogError } from "@/lib/admin-catalog";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import {
  createFullProductWithColorsDomain,
  type CreateFullProductWithColorsResult,
  type UploadedColorImage,
} from "@/lib/admin-product-colors";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { format } from "@/lib/i18n/format";
import { adminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import {
  adminProductNewMessages,
  type AdminProductNewMessages,
} from "@/lib/i18n/messages/admin-product-new";
import { getLocale } from "@/lib/i18n/server";
import { normalizeHex, type ColorInput } from "@/lib/product-colors";
import { buildImagePath, validateImageFile } from "@/lib/product-images";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type CreateProductWithColorsActionState = {
  error?: string | null;
  warning?: string | null;
  productId?: string;
} | null;

interface RawColorPayload {
  name?: string;
  hex?: string;
  price?: string | number;
  compareAtPrice?: string | number | null;
  stockBySize?: Record<string, number | string>;
}

function parseColorsFromFormData(formData: FormData): RawColorPayload[] {
  const colorsJson = formData.get("colors");
  if (typeof colorsJson === "string" && colorsJson.trim().length > 0) {
    try {
      const parsed = JSON.parse(colorsJson);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback a array vacío si falla el JSON
    }
  }
  return [];
}

function parseSizesFromFormData(formData: FormData): string[] {
  const sizesJson = formData.get("sizes");
  if (typeof sizesJson === "string" && sizesJson.trim().length > 0) {
    try {
      const parsed = JSON.parse(sizesJson);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => {
            if (typeof item === "string") return item.trim();
            if (item && typeof item === "object" && "size" in item) {
              return String(item.size).trim();
            }
            return "";
          })
          .filter(Boolean);
      }
    } catch {
      // Fallback a entradas individuales
    }
  }

  return formData
    .getAll("size")
    .map(String)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getColorsValidationSchema(t: AdminProductNewMessages) {
  return z.object({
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
    categoryIds: z.array(z.string().uuid()).default([]),
    status: z.enum(["active", "draft"]).default("active"),
    sizes: z
      .array(z.string().trim().min(1, t.errors.sizeRequired))
      .min(1, t.errors.atLeastOneSize)
      .refine(
        (items) => {
          const lower = items.map((i) => i.toLowerCase());
          return new Set(lower).size === lower.length;
        },
        { message: t.errors.duplicateSizes },
      ),
    colors: z
      .array(
        z
          .object({
            name: z.string().trim().min(1, t.errors.colorNameRequired),
            hex: z.string().trim().min(1, t.errors.colorHexInvalid),
            price: z.string().trim().min(1, t.errors.colorPriceRequired),
            compareAtPrice: z.string().trim().optional().or(z.literal("")),
            stockBySize: z.record(z.string(), z.coerce.number().int().min(0).max(9999)).default({}),
          })
          .refine(
            (c) => normalizeHex(c.hex) !== null,
            { message: t.errors.colorHexInvalid, path: ["hex"] },
          )
          .refine(
            (c) => {
              const cents = parsePriceToCents(c.price);
              return cents !== null && cents >= 0;
            },
            { message: t.errors.colorPriceInvalid, path: ["price"] },
          )
          .refine(
            (c) => {
              if (!c.compareAtPrice) return true;
              const compareCents = parsePriceToCents(c.compareAtPrice);
              const priceCents = parsePriceToCents(c.price);
              if (compareCents === null || priceCents === null) return false;
              return compareCents > priceCents;
            },
            { message: t.errors.colorCompareAtPriceLower, path: ["compareAtPrice"] },
          ),
      )
      .min(1, t.errors.atLeastOneColor)
      .refine(
        (items) => {
          const lower = items.map((i) => i.name.toLowerCase());
          return new Set(lower).size === lower.length;
        },
        { message: t.errors.duplicateColors },
      ),
  });
}

export async function createProductWithColorsAction(
  _prevState: CreateProductWithColorsActionState,
  formData: FormData,
): Promise<CreateProductWithColorsActionState> {
  // 1. requireAdmin PRIMERO
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminProductNewMessages[locale];
  const tCat = adminCatalogMessages[locale];

  // 2. Extraer datos del formulario
  const rawSizes = parseSizesFromFormData(formData);
  const rawColors = parseColorsFromFormData(formData);
  const rawCategories = formData.getAll("categoryIds").map(String).filter(Boolean);

  const rawData = {
    title: formData.get("title"),
    description: formData.get("description"),
    categoryIds: rawCategories,
    status: formData.get("status") ?? "active",
    sizes: rawSizes,
    colors: rawColors.map((c) => ({
      name: c.name ?? "",
      hex: c.hex ?? "",
      price: typeof c.price === "number" ? String(c.price) : (c.price ?? ""),
      compareAtPrice:
        typeof c.compareAtPrice === "number"
          ? String(c.compareAtPrice)
          : (c.compareAtPrice ?? ""),
      stockBySize: c.stockBySize ?? {},
    })),
  };

  // 3. Validación Zod de campos
  const schema = getColorsValidationSchema(t);
  const parsed = schema.safeParse(rawData);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.errors.generic,
    };
  }

  // 4. Extraer y validar archivos de fotos por color
  const colorFiles: File[][] = [];

  for (let ci = 0; ci < parsed.data.colors.length; ci++) {
    const rawFiles = formData
      .getAll(`color_${ci}_photos`)
      .concat(formData.getAll(`color_${ci}_images`))
      .filter((f): f is File => f instanceof File && f.size > 0);

    // Al menos 1 foto obligatoria por color
    if (rawFiles.length === 0) {
      return {
        error: t.errors.colorPhotoRequired,
      };
    }

    // Validar cada foto con validateImageFile
    for (const file of rawFiles) {
      const fileError = validateImageFile({
        type: file.type,
        size: file.size,
      });

      if (fileError) {
        if (fileError === "SIZE_EXCEEDED") {
          return { error: t.errors.imageSizeExceeded };
        }
        if (fileError === "UNSUPPORTED_TYPE") {
          return { error: t.errors.imageUnsupportedType };
        }
        return { error: t.errors.imageInvalid };
      }
    }

    colorFiles.push(rawFiles);
  }

  // 5. Preparar inputs limpios para el dominio
  const domainColors: ColorInput[] = parsed.data.colors.map((c) => {
    const priceCents = parsePriceToCents(c.price)!;
    const compareAtPriceCents = c.compareAtPrice ? parsePriceToCents(c.compareAtPrice) : null;
    const stockBySize: Record<string, number> = {};
    for (const sizeName of parsed.data.sizes) {
      stockBySize[sizeName] = Number(c.stockBySize[sizeName] ?? 0);
    }

    return {
      name: c.name.trim(),
      hex: normalizeHex(c.hex)!,
      priceCents,
      compareAtPriceCents,
      stockBySize,
    };
  });

  const db = getDb();
  let result: CreateFullProductWithColorsResult;

  // 6. Callback para subir fotos a Storage e informar solo las que sí subieron
  const uploadImagesCallback = async (
    productId: string,
    _colorValueIds: Record<string, string>,
  ): Promise<UploadedColorImage[]> => {
    const supabaseAdmin = getSupabaseAdmin();
    const uploadedImages: UploadedColorImage[] = [];
    let positionCounter = 0;

    for (let ci = 0; ci < domainColors.length; ci++) {
      const colorInput = domainColors[ci];
      const files = colorFiles[ci] ?? [];

      for (const file of files) {
        try {
          const storagePath = buildImagePath(productId, file.type);
          const { error: uploadError } = await supabaseAdmin.storage
            .from("product-images")
            .upload(storagePath, file, {
              contentType: file.type,
              upsert: false,
            });

          if (uploadError) {
            console.error(`Error uploading photo for color ${colorInput.name}:`, uploadError);
          } else {
            uploadedImages.push({
              colorName: colorInput.name,
              storagePath,
              position: positionCounter++,
            });
          }
        } catch (uploadEx: unknown) {
          console.error(`Exception uploading photo for color ${colorInput.name}:`, uploadEx);
        }
      }
    }

    return uploadedImages;
  };

  // 7. Llamar a la función de dominio
  try {
    result = await createFullProductWithColorsDomain(db, {
      title: parsed.data.title,
      description: parsed.data.description,
      categoryIds: parsed.data.categoryIds,
      status: parsed.data.status,
      adminId: admin.id,
      sizes: parsed.data.sizes,
      colors: domainColors,
      uploadImages: uploadImagesCallback,
    });
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (tCat.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error creating full product with colors via domain:", err);
    return { error: t.errors.generic };
  }

  // 8. Revalidar rutas
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/");

  // 9. Si el producto quedó en borrador por faltar imágenes o hubo advertencia
  if (result.warning === "MISSING_COLOR_IMAGES" || result.missingColors.length > 0) {
    return {
      warning: format(t.warnings.colorsMissingImages, {
        colors: result.missingColors.join(", "),
      }),
      productId: result.product.id,
    };
  }

  // 10. Redirigir a la ficha del producto creado
  redirect(`/admin/products/${result.product.id}`);
}
