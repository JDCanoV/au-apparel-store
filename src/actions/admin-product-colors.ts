"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, max } from "drizzle-orm";
import { z } from "zod";

import { CatalogError, type AdminCatalogDb } from "@/lib/admin-catalog";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import {
  createFullProductWithColorsDomain,
  type CreateFullProductWithColorsResult,
  type UploadedColorImage,
} from "@/lib/admin-product-colors";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { productImages, products } from "@/lib/db/schema";
import { format } from "@/lib/i18n/format";
import { adminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import {
  adminProductNewMessages,
  type AdminProductNewMessages,
} from "@/lib/i18n/messages/admin-product-new";
import { getLocale } from "@/lib/i18n/server";
import {
  addColorToProduct,
  addSizeToColoredProduct,
  archiveColor,
  normalizeHex,
  setImageColor,
  updateColor,
  type ColorInput,
} from "@/lib/product-colors";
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

// ---------------------------------------------------------------------------
// Helpers para la gestión de colores en la ficha del producto
// ---------------------------------------------------------------------------

export type AdminColorActionState = {
  error?: string | null;
  warning?: string | null;
  success?: boolean;
  colorValueId?: string;
  sizeValueId?: string;
} | null;

async function validateImageContent(file: File): Promise<boolean> {
  const buffer = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length < 4) return false;

  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;

  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  return isPng || isJpeg || isWebp;
}

async function getProductSlug(db: AdminCatalogDb, productId: string): Promise<string | null> {
  const [p] = await db
    .select({ slug: products.slug })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  return p?.slug ?? null;
}

async function revalidateProductPaths(productId: string, slug?: string | null): Promise<void> {
  revalidatePath(`/admin/products/${productId}`);
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/");
  if (slug) {
    revalidatePath(`/shop/${slug}`);
  }
}

/**
 * 1. addColorAction: agrega un nuevo color a un producto con colores.
 */
export async function addColorAction(
  prevStateOrFormData: AdminColorActionState | FormData,
  formDataOrUndefined?: FormData,
): Promise<AdminColorActionState> {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const formData = formDataOrUndefined instanceof FormData
    ? formDataOrUndefined
    : (prevStateOrFormData instanceof FormData ? prevStateOrFormData : new FormData());

  const productId = formData.get("productId");
  const name = formData.get("name");
  const hex = formData.get("hex");
  const price = formData.get("price");
  const compareAtPrice = formData.get("compareAtPrice");
  const rawStockBySize = formData.get("stockBySize");

  const addColorSchema = z
    .object({
      productId: z.string().uuid(t.actions.invalidProductId),
      name: z.string().trim().min(1, t.actions.COLOR_NAME_REQUIRED),
      hex: z.string().trim().refine((h) => normalizeHex(h) !== null, {
        message: t.actions.COLOR_HEX_INVALID,
      }),
      price: z.string().trim().min(1, t.actions.priceRequired).refine(
        (p) => parsePriceToCents(p) !== null && parsePriceToCents(p)! >= 0,
        { message: t.actions.priceInvalid },
      ),
      compareAtPrice: z.string().trim().nullish(),
    })
    .refine(
      (data) => {
        if (!data.compareAtPrice) return true;
        const compCents = parsePriceToCents(data.compareAtPrice);
        const priceCents = parsePriceToCents(data.price);
        if (compCents === null || priceCents === null) return false;
        return compCents > priceCents;
      },
      {
        message: t.actions.COMPARE_AT_PRICE_LOWER,
        path: ["compareAtPrice"],
      },
    );

  const parsed = addColorSchema.safeParse({
    productId,
    name,
    hex,
    price,
    compareAtPrice: compareAtPrice ? String(compareAtPrice) : undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? t.actions.invalidData };
  }

  let stockBySize: Record<string, number> = {};
  if (typeof rawStockBySize === "string" && rawStockBySize.trim()) {
    try {
      stockBySize = JSON.parse(rawStockBySize);
    } catch {
      // fallback
    }
  }

  const rawFiles = formData
    .getAll("photos")
    .concat(formData.getAll("images"))
    .concat(formData.getAll("files"))
    .filter((f): f is File => f instanceof File && f.size > 0);

  if (rawFiles.length === 0) {
    return { error: t.actions.COLOR_IMAGE_REQUIRED };
  }

  for (const file of rawFiles) {
    const fileError = validateImageFile({ type: file.type, size: file.size });
    if (fileError) {
      if (fileError === "SIZE_EXCEEDED") return { error: t.actions.imageSizeExceeded };
      if (fileError === "UNSUPPORTED_TYPE") return { error: t.actions.imageUnsupportedType };
      return { error: t.actions.imageContentInvalid };
    }
    const isContentValid = await validateImageContent(file);
    if (!isContentValid) {
      return { error: t.actions.imageContentInvalid };
    }
  }

  const db = getDb();
  const priceCents = parsePriceToCents(parsed.data.price)!;
  const compareAtPriceCents = parsed.data.compareAtPrice
    ? parsePriceToCents(parsed.data.compareAtPrice)
    : null;

  try {
    const slug = await getProductSlug(db, parsed.data.productId);
    const addResult = await addColorToProduct(db, {
      productId: parsed.data.productId,
      name: parsed.data.name,
      hex: parsed.data.hex,
      priceCents,
      compareAtPriceCents,
      stockBySize,
      adminId: admin.id,
    });

    const supabaseAdmin = getSupabaseAdmin();
    const [maxRecord] = await db
      .select({ maxPos: max(productImages.position) })
      .from(productImages)
      .where(eq(productImages.product_id, parsed.data.productId));
    let nextPos = (maxRecord?.maxPos ?? -1) + 1;

    let hasUploadFailures = false;
    for (const file of rawFiles) {
      try {
        const storagePath = buildImagePath(parsed.data.productId, file.type);
        const { error: uploadError } = await supabaseAdmin.storage
          .from("product-images")
          .upload(storagePath, file, { contentType: file.type, upsert: false });

        if (uploadError) {
          console.error("Storage upload error for color photo:", uploadError);
          hasUploadFailures = true;
        } else {
          await db.insert(productImages).values({
            product_id: parsed.data.productId,
            storage_path: storagePath,
            alt_text: `${parsed.data.name}`,
            position: nextPos++,
            color_value_id: addResult.colorValueId,
          });
        }
      } catch (ex) {
        console.error("Exception uploading color photo:", ex);
        hasUploadFailures = true;
      }
    }

    await revalidateProductPaths(parsed.data.productId, slug);

    if (hasUploadFailures) {
      return {
        success: true,
        warning: t.colorsSection.photoUploadFailedWarning,
        colorValueId: addResult.colorValueId,
      };
    }

    return {
      success: true,
      colorValueId: addResult.colorValueId,
    };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (t.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error in addColorAction:", err);
    return { error: t.actions.invalidData };
  }
}

/**
 * 2. updateColorAction: edita nombre, hex y precios de un color (actualiza variantes).
 */
export async function updateColorAction(
  prevStateOrFormData: AdminColorActionState | FormData,
  formDataOrUndefined?: FormData,
): Promise<AdminColorActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const formData = formDataOrUndefined instanceof FormData
    ? formDataOrUndefined
    : (prevStateOrFormData instanceof FormData ? prevStateOrFormData : new FormData());

  const productId = formData.get("productId");
  const colorValueId = formData.get("colorValueId");
  const name = formData.get("name");
  const hex = formData.get("hex");
  const price = formData.get("price");
  const compareAtPrice = formData.get("compareAtPrice");

  const updateColorSchema = z
    .object({
      productId: z.string().uuid(t.actions.invalidProductId),
      colorValueId: z.string().uuid(t.actions.invalidData),
      name: z.string().trim().min(1, t.actions.COLOR_NAME_REQUIRED),
      hex: z.string().trim().refine((h) => normalizeHex(h) !== null, {
        message: t.actions.COLOR_HEX_INVALID,
      }),
      price: z.string().trim().min(1, t.actions.priceRequired).refine(
        (p) => parsePriceToCents(p) !== null && parsePriceToCents(p)! >= 0,
        { message: t.actions.priceInvalid },
      ),
      compareAtPrice: z.string().trim().nullish(),
    })
    .refine(
      (data) => {
        if (!data.compareAtPrice) return true;
        const compCents = parsePriceToCents(data.compareAtPrice);
        const priceCents = parsePriceToCents(data.price);
        if (compCents === null || priceCents === null) return false;
        return compCents > priceCents;
      },
      {
        message: t.actions.COMPARE_AT_PRICE_LOWER,
        path: ["compareAtPrice"],
      },
    );

  const parsed = updateColorSchema.safeParse({
    productId,
    colorValueId,
    name,
    hex,
    price,
    compareAtPrice: compareAtPrice ? String(compareAtPrice) : undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? t.actions.invalidData };
  }

  const db = getDb();
  const priceCents = parsePriceToCents(parsed.data.price)!;
  const compareAtPriceCents = parsed.data.compareAtPrice
    ? parsePriceToCents(parsed.data.compareAtPrice)
    : null;

  try {
    const slug = await getProductSlug(db, parsed.data.productId);
    await updateColor(db, {
      colorValueId: parsed.data.colorValueId,
      name: parsed.data.name,
      hex: parsed.data.hex,
      priceCents,
      compareAtPriceCents,
    });

    await revalidateProductPaths(parsed.data.productId, slug);
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (t.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error in updateColorAction:", err);
    return { error: t.actions.invalidData };
  }
}

/**
 * 3. archiveColorAction: archiva todas las variantes de un color.
 */
export async function archiveColorAction(
  input: { productId: string; colorValueId: string } | FormData,
): Promise<AdminColorActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const raw = input instanceof FormData
    ? { productId: input.get("productId"), colorValueId: input.get("colorValueId") }
    : input;

  const schema = z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    colorValueId: z.string().uuid(t.actions.invalidData),
  });

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? t.actions.invalidData };
  }

  const db = getDb();
  try {
    const slug = await getProductSlug(db, parsed.data.productId);
    await archiveColor(db, { colorValueId: parsed.data.colorValueId });

    await revalidateProductPaths(parsed.data.productId, slug);
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (t.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error in archiveColorAction:", err);
    return { error: t.actions.invalidData };
  }
}

/**
 * 4. addColoredSizeAction: agrega una nueva talla a todos los colores activos.
 */
export async function addColoredSizeAction(
  prevStateOrFormData: AdminColorActionState | FormData,
  formDataOrUndefined?: FormData,
): Promise<AdminColorActionState> {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const formData = formDataOrUndefined instanceof FormData
    ? formDataOrUndefined
    : (prevStateOrFormData instanceof FormData ? prevStateOrFormData : new FormData());

  const productId = formData.get("productId");
  const size = formData.get("size");
  const rawStockByColor = formData.get("stockByColor");

  const schema = z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    size: z.string().trim().min(1, t.actions.SIZE_NAME_REQUIRED).max(60),
  });

  const parsed = schema.safeParse({ productId, size });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? t.actions.invalidData };
  }

  let stockByColor: Record<string, number> = {};
  if (typeof rawStockByColor === "string" && rawStockByColor.trim()) {
    try {
      stockByColor = JSON.parse(rawStockByColor);
    } catch {
      // fallback
    }
  }

  const db = getDb();
  try {
    const slug = await getProductSlug(db, parsed.data.productId);
    const result = await addSizeToColoredProduct(db, {
      productId: parsed.data.productId,
      size: parsed.data.size,
      stockByColor,
      adminId: admin.id,
    });

    await revalidateProductPaths(parsed.data.productId, slug);
    return { success: true, sizeValueId: result.sizeValueId };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (t.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error in addColoredSizeAction:", err);
    return { error: t.actions.invalidData };
  }
}

/**
 * 5. convertToColorsAction: convierte un producto sin colores en producto con colores.
 */
export async function convertToColorsAction(
  prevStateOrFormData: AdminColorActionState | FormData,
  formDataOrUndefined?: FormData,
): Promise<AdminColorActionState> {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const formData = formDataOrUndefined instanceof FormData
    ? formDataOrUndefined
    : (prevStateOrFormData instanceof FormData ? prevStateOrFormData : new FormData());

  const productId = formData.get("productId");
  const existingColorName = formData.get("existingColorName");
  const existingColorHex = formData.get("existingColorHex");

  const newColorName = formData.get("newColorName");
  const newColorHex = formData.get("newColorHex");
  const newColorPrice = formData.get("newColorPrice");
  const newColorCompareAtPrice = formData.get("newColorCompareAtPrice");
  const rawNewColorStock = formData.get("newColorStockBySize");

  const schema = z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    existingColorName: z.string().trim().min(1, t.actions.COLOR_NAME_REQUIRED),
    existingColorHex: z.string().trim().refine((h) => normalizeHex(h) !== null, {
      message: t.actions.COLOR_HEX_INVALID,
    }),
    newColorName: z.string().trim().nullish(),
    newColorHex: z.string().trim().nullish(),
    newColorPrice: z.string().trim().nullish(),
    newColorCompareAtPrice: z.string().trim().nullish(),
  });

  const parsed = schema.safeParse({
    productId,
    existingColorName,
    existingColorHex,
    newColorName: newColorName ? String(newColorName) : undefined,
    newColorHex: newColorHex ? String(newColorHex) : undefined,
    newColorPrice: newColorPrice ? String(newColorPrice) : undefined,
    newColorCompareAtPrice: newColorCompareAtPrice ? String(newColorCompareAtPrice) : undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? t.actions.invalidData };
  }

  const hasNewColor = Boolean(parsed.data.newColorName?.trim());
  let newPriceCents: number | undefined;
  let newCompareAtCents: number | null | undefined;
  let newStockBySize: Record<string, number> = {};

  if (hasNewColor) {
    if (!parsed.data.newColorHex || normalizeHex(parsed.data.newColorHex) === null) {
      return { error: t.actions.COLOR_HEX_INVALID };
    }
    if (!parsed.data.newColorPrice) {
      return { error: t.actions.priceRequired };
    }
    const cents = parsePriceToCents(parsed.data.newColorPrice);
    if (cents === null || cents < 0) {
      return { error: t.actions.priceInvalid };
    }
    newPriceCents = cents;

    if (parsed.data.newColorCompareAtPrice) {
      const comp = parsePriceToCents(parsed.data.newColorCompareAtPrice);
      if (comp === null || comp < 0) {
        return { error: t.actions.compareAtPriceInvalid };
      }
      if (comp <= cents) {
        return { error: t.actions.COMPARE_AT_PRICE_LOWER };
      }
      newCompareAtCents = comp;
    }

    if (typeof rawNewColorStock === "string" && rawNewColorStock.trim()) {
      try {
        newStockBySize = JSON.parse(rawNewColorStock);
      } catch {
        // fallback
      }
    }
  }

  const rawFiles = formData
    .getAll("photos")
    .concat(formData.getAll("images"))
    .concat(formData.getAll("files"))
    .filter((f): f is File => f instanceof File && f.size > 0);

  const db = getDb();
  try {
    const slug = await getProductSlug(db, parsed.data.productId);
    const result = await addColorToProduct(db, {
      productId: parsed.data.productId,
      name: hasNewColor ? parsed.data.newColorName! : undefined,
      hex: hasNewColor ? parsed.data.newColorHex! : undefined,
      priceCents: newPriceCents,
      compareAtPriceCents: newCompareAtCents,
      stockBySize: newStockBySize,
      adminId: admin.id,
      existingVariantsColor: {
        name: parsed.data.existingColorName,
        hex: parsed.data.existingColorHex,
      },
    });

    if (rawFiles.length > 0) {
      const supabaseAdmin = getSupabaseAdmin();
      const [maxRecord] = await db
        .select({ maxPos: max(productImages.position) })
        .from(productImages)
        .where(eq(productImages.product_id, parsed.data.productId));
      let nextPos = (maxRecord?.maxPos ?? -1) + 1;

      for (const file of rawFiles) {
        try {
          const storagePath = buildImagePath(parsed.data.productId, file.type);
          const { error: uploadError } = await supabaseAdmin.storage
            .from("product-images")
            .upload(storagePath, file, { contentType: file.type, upsert: false });

          if (!uploadError) {
            await db.insert(productImages).values({
              product_id: parsed.data.productId,
              storage_path: storagePath,
              alt_text: hasNewColor ? parsed.data.newColorName! : parsed.data.existingColorName,
              position: nextPos++,
              color_value_id: result.colorValueId,
            });
          }
        } catch (ex) {
          console.error("Exception uploading photo during convert:", ex);
        }
      }
    }

    await revalidateProductPaths(parsed.data.productId, slug);
    return { success: true, colorValueId: result.colorValueId };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (t.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error in convertToColorsAction:", err);
    return { error: t.actions.invalidData };
  }
}

/**
 * 6. setImageColorAction: asigna o quita el color de una foto.
 */
export async function setImageColorAction(
  input: { productId: string; imageId: string; colorValueId: string | null } | FormData,
): Promise<AdminColorActionState> {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const raw = input instanceof FormData
    ? {
        productId: input.get("productId"),
        imageId: input.get("imageId"),
        colorValueId: input.get("colorValueId") ? String(input.get("colorValueId")) : null,
      }
    : input;

  const schema = z.object({
    productId: z.string().uuid(t.actions.invalidProductId),
    imageId: z.string().uuid(t.actions.invalidImageId),
    colorValueId: z.string().uuid().nullable().optional(),
  });

  const parsed = schema.safeParse({
    productId: raw.productId,
    imageId: raw.imageId,
    colorValueId: raw.colorValueId === "" || raw.colorValueId === "none" ? null : raw.colorValueId,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? t.actions.invalidData };
  }

  const db = getDb();
  try {
    const slug = await getProductSlug(db, parsed.data.productId);
    await setImageColor(db, {
      imageId: parsed.data.imageId,
      colorValueId: parsed.data.colorValueId ?? null,
    });

    await revalidateProductPaths(parsed.data.productId, slug);
    return { success: true };
  } catch (err: unknown) {
    if (err instanceof CatalogError) {
      const translated = (t.actions as Record<string, string>)[err.code];
      return { error: translated ?? err.message };
    }
    console.error("Error in setImageColorAction:", err);
    return { error: t.actions.invalidData };
  }
}
