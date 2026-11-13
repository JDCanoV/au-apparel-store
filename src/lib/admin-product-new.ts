import { and, eq, inArray, sql } from "drizzle-orm";

import {
  CatalogError,
  pgError,
  slugify,
  type AdminCatalogDb,
  type AdminCatalogTx,
} from "./admin-catalog";
import {
  categories,
  inventory,
  productCategories,
  products,
  variants,
} from "./db/schema";
import type * as schema from "./db/schema";

export type AdminProductNewDbOrTx = AdminCatalogDb | AdminCatalogTx;

export interface SizeStockInput {
  size: string;
  quantity: number;
}

export interface CreateFullProductParams {
  title: string;
  description?: string | null;
  priceCents: number;
  compareAtPriceCents?: number | null;
  sizes: SizeStockInput[];
  categoryIds?: string[];
  status?: "draft" | "active" | "archived";
  adminId: string;
}

export interface CreateFullProductResult {
  product: schema.Product;
  variants: schema.Variant[];
}

/**
 * Normaliza el nombre de una talla para usar en el SKU:
 * Elimina acentos, pasa a mayúsculas y sustituye caracteres especiales por guiones.
 * Ej: "S" -> "S", "Talla única" -> "TALLA-UNICA", "Única" -> "UNICA".
 */
export function normalizeSize(size: string): string {
  const clean = size
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || "SIZE";
}

/**
 * Genera el prefijo base del SKU:
 * Slug en MAYÚSCULAS sin guiones, con un máximo de 20 caracteres.
 */
export function generateBaseSkuPrefix(productSlug: string): string {
  const stripped = productSlug.replace(/-/g, "").toUpperCase();
  return stripped.slice(0, 20) || "PROD";
}

/**
 * Genera el candidato inicial de SKU:
 * {slugSinGuionesMax20}-{tallaNormalizada}
 */
export function buildCandidateSku(productSlug: string, size: string): string {
  const prefix = generateBaseSkuPrefix(productSlug);
  const sizePart = normalizeSize(size);
  return `${prefix}-${sizePart}`;
}

/**
 * Resuelve un slug único para el producto en caso de colisión:
 * slugify(title) -> slugify(title)-2 -> slugify(title)-3 ...
 */
export async function resolveUniqueSlug(
  tx: AdminCatalogTx,
  title: string,
): Promise<string> {
  const baseSlug = slugify(title);
  if (!baseSlug) {
    throw new CatalogError("El título no genera un slug válido", "SLUG_INVALID");
  }

  let candidate = baseSlug;
  let counter = 2;

  while (true) {
    const existing = await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, candidate))
      .limit(1);

    if (existing.length === 0) {
      return candidate;
    }
    candidate = `${baseSlug}-${counter}`;
    counter++;
  }
}

/**
 * Resuelve un SKU único para una variante en caso de colisión:
 * candidate -> candidate-2 -> candidate-3 ...
 * Tomando en cuenta tanto variantes existentes en DB como variantes del mismo lote.
 */
export async function resolveUniqueSku(
  tx: AdminCatalogTx,
  baseSku: string,
  usedSkusInBatch: Set<string>,
): Promise<string> {
  let candidate = baseSku;
  let counter = 2;

  while (true) {
    if (!usedSkusInBatch.has(candidate)) {
      const existing = await tx
        .select({ id: variants.id })
        .from(variants)
        .where(eq(variants.sku, candidate))
        .limit(1);

      if (existing.length === 0) {
        usedSkusInBatch.add(candidate);
        return candidate;
      }
    }
    candidate = `${baseSku}-${counter}`;
    counter++;
  }
}

/**
 * Crea un producto completo en UNA sola transacción:
 * 1. Producto (con slug autogenerado a partir del nombre).
 * 2. Categorías asociadas en product_categories.
 * 3. Variantes (tallas con orden/position y SKU autogenerado con sufijo si choca).
 * 4. Fila en inventory para cada variante.
 * 5. Stock inicial via función SQL adjust_stock (motivo 'restock', id del admin).
 */
export async function createFullProduct(
  dbOrTx: AdminProductNewDbOrTx,
  {
    title,
    description,
    priceCents,
    compareAtPriceCents,
    sizes,
    categoryIds = [],
    status = "active",
    adminId,
  }: CreateFullProductParams,
): Promise<CreateFullProductResult> {
  const cleanTitle = title?.trim();
  if (!cleanTitle) {
    throw new CatalogError("El título del producto es obligatorio", "TITLE_REQUIRED");
  }

  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new CatalogError(
      "El precio debe ser un número entero mayor o igual a 0",
      "PRICE_INVALID",
    );
  }

  if (compareAtPriceCents !== undefined && compareAtPriceCents !== null) {
    if (!Number.isInteger(compareAtPriceCents) || compareAtPriceCents < 0) {
      throw new CatalogError(
        "El precio de comparación debe ser un número entero mayor o igual a 0",
        "COMPARE_AT_PRICE_INVALID",
      );
    }
    if (compareAtPriceCents <= priceCents) {
      throw new CatalogError(
        "El precio de comparación debe ser mayor al precio",
        "COMPARE_AT_PRICE_LOWER",
      );
    }
  }

  if (!Array.isArray(sizes) || sizes.length === 0) {
    throw new CatalogError("Debe incluir al menos una talla", "VARIANT_TITLE_REQUIRED");
  }

  const normalizedSizesSeen = new Set<string>();
  for (const s of sizes) {
    const cleanSize = s.size?.trim();
    if (!cleanSize) {
      throw new CatalogError("Todas las tallas deben tener un nombre", "VARIANT_TITLE_REQUIRED");
    }
    const lowerKey = cleanSize.toLowerCase();
    if (normalizedSizesSeen.has(lowerKey)) {
      throw new CatalogError("No puede haber tallas repetidas", "VARIANT_TITLE_REQUIRED");
    }
    normalizedSizesSeen.add(lowerKey);

    if (!Number.isInteger(s.quantity) || s.quantity < 0 || s.quantity > 9999) {
      throw new CatalogError(
        "La cantidad de inventario debe ser un entero entre 0 y 9999",
        "STOCK_ADJUSTMENT_INVALID",
      );
    }
  }

  if (!adminId?.trim()) {
    throw new CatalogError("El identificador del admin es obligatorio", "ADMIN_ID_REQUIRED");
  }

  if (!["draft", "active", "archived"].includes(status)) {
    throw new CatalogError("Estado de producto inválido", "STATUS_INVALID");
  }

  return await dbOrTx.transaction(async (tx) => {
    // 1. Slug único
    const productSlug = await resolveUniqueSlug(tx, cleanTitle);

    // 2. Insertar producto
    let product: schema.Product;
    try {
      const [insertedProduct] = await tx
        .insert(products)
        .values({
          title: cleanTitle,
          slug: productSlug,
          description: description?.trim() || null,
          status,
          published_at: status === "active" ? new Date() : null,
        })
        .returning();
      product = insertedProduct;
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).code === "23505") {
        throw new CatalogError(
          `Ya existe un producto con el slug "${productSlug}"`,
          "SLUG_CONFLICT",
          { cause: err },
        );
      }
      throw err;
    }

    // 3. Categorías
    const uniqueCategoryIds = Array.from(new Set(categoryIds.filter(Boolean)));
    if (uniqueCategoryIds.length > 0) {
      const validCategories = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(inArray(categories.id, uniqueCategoryIds));

      if (validCategories.length > 0) {
        await tx
          .insert(productCategories)
          .values(
            validCategories.map((cat) => ({
              product_id: product.id,
              category_id: cat.id,
            })),
          )
          .onConflictDoNothing();
      }
    }

    // 4. Variantes, Inventory y ajuste inicial de stock
    const createdVariants: schema.Variant[] = [];
    const usedSkusInBatch = new Set<string>();

    for (let i = 0; i < sizes.length; i++) {
      const sizeItem = sizes[i];
      const cleanSize = sizeItem.size.trim();
      const baseSku = buildCandidateSku(productSlug, cleanSize);
      const uniqueSku = await resolveUniqueSku(tx, baseSku, usedSkusInBatch);

      const [variant] = await tx
        .insert(variants)
        .values({
          product_id: product.id,
          sku: uniqueSku,
          title: cleanSize,
          price_cents: priceCents,
          compare_at_price_cents: compareAtPriceCents ?? null,
          position: i,
          status: "active",
        })
        .returning();

      createdVariants.push(variant);

      // Fila de inventory inicial en 0
      await tx
        .insert(inventory)
        .values({
          variant_id: variant.id,
          stock_on_hand: 0,
          stock_reserved: 0,
        })
        .onConflictDoNothing();

      // Ajuste de stock si cantidad inicial > 0
      if (sizeItem.quantity > 0) {
        try {
          await tx.execute(
            sql`select adjust_stock(
              ${variant.id}::uuid,
              ${sizeItem.quantity}::integer,
              'restock'::text,
              null::text,
              ${adminId}::uuid
            ) as adjust_stock`,
          );
        } catch (err: unknown) {
          if (err instanceof CatalogError) throw err;
          if (pgError(err).message.includes("AJUSTE_INVALIDO")) {
            throw new CatalogError(
              "El ajuste de stock no es válido",
              "STOCK_ADJUSTMENT_INVALID",
              { cause: err },
            );
          }
          throw err;
        }
      }
    }

    return {
      product,
      variants: createdVariants,
    };
  });
}
