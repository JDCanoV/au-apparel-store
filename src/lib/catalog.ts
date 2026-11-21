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
  offset?: number;
  categorySlug?: string;
  db?: CatalogDb;
}

export interface CountActiveProductsOptions {
  categorySlug?: string;
  db?: CatalogDb;
}

/**
 * Retorna las condiciones SQL base para productos activos,
 * filtrando opcionalmente por categoría activa si categorySlug está presente.
 */
function buildActiveProductConditions(categorySlug?: string) {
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

  return conditions;
}

/**
 * Cuenta la cantidad total de productos activos que coinciden con el filtro
 * (y categoría activa si viene categorySlug).
 */
export async function countActiveProducts(
  options: CountActiveProductsOptions = {},
): Promise<number> {
  if (!isDbConfigured && !options.db) {
    return 0;
  }

  const db = options.db ?? getDb();
  const conditions = buildActiveProductConditions(options.categorySlug);

  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(products)
    .where(and(...conditions));

  return row?.count ?? 0;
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
 * - Si `limit` está presente: ordena por `published_at DESC NULLS LAST`, `title ASC`, `id ASC`.
 * - Sin `limit`: conserva el orden actual de /shop (`title ASC`, `id ASC`).
 * - Si `offset` está presente: salta los primeros N productos.
 * - Las consultas de variantes, fotos y colores solo para los IDs de la página.
 */
export async function getActiveProductCards(
  options: GetActiveProductCardsOptions = {},
): Promise<ProductCardData[]> {
  if (!isDbConfigured && !options.db) {
    return [];
  }

  const db = options.db ?? getDb();
  const { limit, offset, categorySlug } = options;

  const conditions = buildActiveProductConditions(categorySlug);

  const baseOrder =
    limit !== undefined
      ? [
          sql`${products.published_at} desc nulls last`,
          products.title,
          products.id,
        ]
      : [products.title, products.id];

  const productQuery = db
    .select({
      id: products.id,
      slug: products.slug,
      title: products.title,
      publishedAt: products.published_at,
    })
    .from(products)
    .where(and(...conditions))
    .orderBy(...baseOrder);

  const productRows = await (limit !== undefined
    ? offset !== undefined && offset > 0
      ? productQuery.limit(limit).offset(offset)
      : productQuery.limit(limit)
    : offset !== undefined && offset > 0
      ? productQuery.offset(offset)
      : productQuery);

  if (productRows.length === 0) {
    return [];
  }

  const productIds = productRows.map((p) => p.id);

  const [variantRows, imageRows, colorRows] = await Promise.all([
    db
      .select({
        productId: variants.product_id,
        priceCents: variants.price_cents,
        compareAtCents: variants.compare_at_price_cents,
        stockAvailable: inventory.stock_available,
        trackInventory: variants.track_inventory,
        allowBackorder: variants.allow_backorder,
      })
      .from(variants)
      .leftJoin(inventory, eq(inventory.variant_id, variants.id))
      .where(
        and(
          inArray(variants.product_id, productIds),
          eq(variants.status, "active"),
        ),
      )
      .orderBy(variants.product_id, variants.position, variants.id),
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

  const grouped = new Map<string, ProductCardData>();
  for (const row of productRows) {
    grouped.set(row.id, {
      id: row.id,
      slug: row.slug,
      title: row.title,
      publishedAt: row.publishedAt,
      primaryImage: null,
      variants: [],
      colors: [],
    });
  }

  for (const v of variantRows) {
    const entry = grouped.get(v.productId);
    if (entry) {
      entry.variants.push({
        priceCents: v.priceCents,
        compareAtCents: v.compareAtCents,
        stockAvailable: v.stockAvailable,
        trackInventory: v.trackInventory,
        allowBackorder: v.allowBackorder,
      });
    }
  }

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

  for (const c of colorRows) {
    const entry = grouped.get(c.productId);
    if (entry) {
      if (!entry.colors) {
        entry.colors = [];
      }
      entry.colors.push({
        id: c.id,
        name: c.name,
        hex: c.hex,
      });
    }
  }

  for (const [productId, product] of grouped) {
    product.primaryImage = primaryImages.get(productId) ?? null;
  }

  return Array.from(grouped.values());
}
