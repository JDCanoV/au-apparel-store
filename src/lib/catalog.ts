import { and, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { getDb } from "./db";
import type * as schema from "./db/schema";
import {
  categories,
  inventory,
  productCategories,
  productImages,
  productOptions,
  productOptionValues,
  products,
  variantOptionValues,
  variants,
} from "./db/schema";
import { isDbConfigured } from "./env";
import type { ProductCardColorItem, ProductCardData } from "./product-card";

export type CatalogDb = PostgresJsDatabase<typeof schema>;

export interface ShopCategory {
  id: string;
  slug: string;
  name: string;
  name_es: string | null;
  position?: number;
}

export interface GetActiveProductCardsOptions {
  limit?: number;
  categorySlug?: string;
  db?: CatalogDb;
}

/**
 * Carga las categorías activas que tengan al menos un producto activo,
 * ordenadas por posición ascendente y luego por nombre.
 * Realiza la búsqueda en una sola query sin problema de N+1.
 */
export async function getShopCategories(
  dbInstance?: CatalogDb,
): Promise<ShopCategory[]> {
  if (!isDbConfigured && !dbInstance) {
    return [];
  }

  const db = dbInstance ?? getDb();

  return db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      name_es: categories.name_es,
    })
    .from(categories)
    .where(
      and(
        eq(categories.is_active, true),
        sql`exists (
          select 1
          from ${productCategories}
          inner join ${products} on ${products.id} = ${productCategories.product_id}
          where ${productCategories.category_id} = ${categories.id}
            and ${products.status} = 'active'
        )`,
      ),
    )
    .orderBy(categories.position, categories.name);
}

/**
 * Busca una categoría activa por su slug.
 * Retorna null si no existe o si está oculta (is_active = false).
 */
export async function getActiveCategoryBySlug(
  slug: string,
  dbInstance?: CatalogDb,
): Promise<ShopCategory | null> {
  if (!isDbConfigured && !dbInstance) {
    return null;
  }

  const db = dbInstance ?? getDb();
  const [row] = await db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      name_es: categories.name_es,
    })
    .from(categories)
    .where(and(eq(categories.slug, slug), eq(categories.is_active, true)))
    .limit(1);

  return row ?? null;
}

/**
 * Carga las tarjetas de productos activos agrupadas por producto con sus variantes
 * y su imagen de portada, sin problema de N+1 queries.
 *
 * - Si `categorySlug` está presente: filtra únicamente a productos que pertenezcan a esa categoría activa.
 * - Si `limit` está presente: ordena por `published_at DESC NULLS LAST` y luego `title ASC`.
 * - Sin `limit`: conserva el orden actual de /shop (`title ASC`, `variants.position ASC`).
 */
export async function getActiveProductCards(
  options: GetActiveProductCardsOptions = {},
): Promise<ProductCardData[]> {
  if (!isDbConfigured && !options.db) {
    return [];
  }

  const db = options.db ?? getDb();
  const { limit, categorySlug } = options;

  const conditions = [eq(products.status, "active")];

  if (categorySlug) {
    conditions.push(
      sql`exists (
        select 1
        from ${productCategories}
        inner join ${categories} on ${categories.id} = ${productCategories.category_id}
        where ${productCategories.product_id} = ${products.id}
          and ${categories.slug} = ${categorySlug}
          and ${categories.is_active} = true
      )`,
    );
  }

  const baseQuery = db
    .select({
      productId: products.id,
      productSlug: products.slug,
      productTitle: products.title,
      publishedAt: products.published_at,
      priceCents: variants.price_cents,
      compareAtCents: variants.compare_at_price_cents,
      stockAvailable: inventory.stock_available,
      trackInventory: variants.track_inventory,
      allowBackorder: variants.allow_backorder,
    })
    .from(products)
    .innerJoin(variants, eq(variants.product_id, products.id))
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(and(...conditions));

  const rows = await (limit !== undefined
    ? baseQuery.orderBy(
        sql`${products.published_at} desc nulls last`,
        products.title,
        variants.position,
      )
    : baseQuery.orderBy(products.title, variants.position));

  if (rows.length === 0) {
    return [];
  }

  const grouped = new Map<string, ProductCardData>();
  for (const row of rows) {
    let entry = grouped.get(row.productId);
    if (!entry) {
      if (limit !== undefined && grouped.size >= limit) {
        continue;
      }
      entry = {
        id: row.productId,
        slug: row.productSlug,
        title: row.productTitle,
        publishedAt: row.publishedAt,
        primaryImage: null,
        variants: [],
      };
      grouped.set(row.productId, entry);
    }
    entry.variants.push({
      priceCents: row.priceCents,
      compareAtCents: row.compareAtCents,
      stockAvailable: row.stockAvailable,
      trackInventory: row.trackInventory,
      allowBackorder: row.allowBackorder,
    });
  }

  const productIds = Array.from(grouped.keys());
  if (productIds.length === 0) {
    return [];
  }

  const [imageRows, colorRows] = await Promise.all([
    db
      .select({
        productId: productImages.product_id,
        storagePath: productImages.storage_path,
        altText: productImages.alt_text,
        position: productImages.position,
      })
      .from(productImages)
      .where(inArray(productImages.product_id, productIds))
      .orderBy(
        productImages.product_id,
        productImages.position,
        productImages.created_at,
      ),
    db
      .selectDistinct({
        productId: productOptions.product_id,
        id: productOptionValues.id,
        name: productOptionValues.value,
        hex: productOptionValues.swatch_hex,
        position: productOptionValues.position,
      })
      .from(productOptionValues)
      .innerJoin(
        productOptions,
        eq(productOptions.id, productOptionValues.option_id),
      )
      .innerJoin(
        variantOptionValues,
        eq(variantOptionValues.option_value_id, productOptionValues.id),
      )
      .innerJoin(
        variants,
        and(
          eq(variants.id, variantOptionValues.variant_id),
          eq(variants.status, "active"),
        ),
      )
      .where(
        and(
          inArray(productOptions.product_id, productIds),
          eq(productOptions.name, "Color"),
        ),
      )
      .orderBy(productOptions.product_id, productOptionValues.position),
  ]);

  const primaryImages = new Map<
    string,
    { storagePath: string; altText: string | null }
  >();
  for (const img of imageRows) {
    if (!primaryImages.has(img.productId)) {
      primaryImages.set(img.productId, {
        storagePath: img.storagePath,
        altText: img.altText,
      });
    }
  }

  const colorsByProduct = new Map<string, ProductCardColorItem[]>();
  for (const c of colorRows) {
    let list = colorsByProduct.get(c.productId);
    if (!list) {
      list = [];
      colorsByProduct.set(c.productId, list);
    }
    list.push({
      id: c.id,
      name: c.name,
      hex: c.hex,
    });
  }

  for (const [productId, product] of grouped) {
    product.primaryImage = primaryImages.get(productId) ?? null;
    product.colors = colorsByProduct.get(productId) ?? [];
  }

  return Array.from(grouped.values());
}
