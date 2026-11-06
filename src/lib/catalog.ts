import { eq, inArray, sql } from "drizzle-orm";

import type { ProductCardData } from "../components/ProductCard";
import { getDb } from "./db";
import { inventory, productImages, products, variants } from "./db/schema";
import { isDbConfigured } from "./env";

export interface GetActiveProductCardsOptions {
  limit?: number;
}

/**
 * Carga las tarjetas de productos activos agrupadas por producto con sus variantes
 * y su imagen de portada, sin problema de N+1 queries.
 *
 * - Si `limit` está presente: ordena por `published_at DESC NULLS LAST` y luego `title ASC`.
 * - Sin `limit`: conserva el orden actual de /shop (`title ASC`, `variants.position ASC`).
 */
export async function getActiveProductCards(
  options: GetActiveProductCardsOptions = {},
): Promise<ProductCardData[]> {
  if (!isDbConfigured) {
    return [];
  }

  const db = getDb();
  const { limit } = options;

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
    .where(eq(products.status, "active"));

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

  const imageRows = await db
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
    );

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

  for (const [productId, product] of grouped) {
    product.primaryImage = primaryImages.get(productId) ?? null;
  }

  return Array.from(grouped.values());
}
