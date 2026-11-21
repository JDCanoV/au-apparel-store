import { format } from "./i18n/format";
import type { ShopMessages } from "./i18n/messages/shop";
import { formatAud } from "./money";

export interface ProductVariantItem {
  priceCents: number;
  compareAtCents?: number | null;
  stockAvailable?: number | null;
  trackInventory: boolean;
  allowBackorder: boolean;
}

export interface ProductCardColorItem {
  id: string;
  name: string;
  hex: string | null;
}

export interface ProductCardData {
  id: string;
  slug: string;
  title: string;
  publishedAt?: Date | string | null;
  primaryImage?: { storagePath: string; altText: string | null } | null;
  variants: ProductVariantItem[];
  colors?: ProductCardColorItem[];
}

/**
 * Retorna true si ninguna variante tiene stock disponible.
 * Una variante no tiene stock si track_inventory = true, allow_backorder = false y stock <= 0.
 */
export function isProductSoldOut(variants: ProductVariantItem[]): boolean {
  if (variants.length === 0) return false;
  return variants.every(
    (v) =>
      v.trackInventory &&
      !v.allowBackorder &&
      (v.stockAvailable ?? 0) <= 0,
  );
}

/**
 * Retorna true si el producto fue publicado en los últimos 30 días.
 */
export function isProductNew(
  publishedAt?: Date | string | null,
  nowMs: number = Date.now(),
): boolean {
  if (!publishedAt) return false;
  const publishedTime = new Date(publishedAt).getTime();
  if (Number.isNaN(publishedTime)) return false;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const diff = nowMs - publishedTime;
  return diff >= 0 && diff <= thirtyDaysMs;
}

/**
 * Calcula la información de precio a mostrar en la tarjeta de producto.
 */
export function getProductCardPrice(
  variants: ProductVariantItem[],
  t: ShopMessages,
): {
  minPrice: number;
  hasMultiplePrices: boolean;
  priceLabel: string;
  compareAtPrice: number | null;
} {
  const prices = variants.map((v) => v.priceCents);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
  const hasMultiplePrices = prices.length > 1 && minPrice !== maxPrice;

  // Tachado: el compare_at de la variante mas barata, solo si es mayor.
  const minCompareAt = variants.find((v) => v.priceCents === minPrice)?.compareAtCents ?? null;
  const compareAtPrice = minCompareAt !== null && minCompareAt > minPrice ? minCompareAt : null;

  const priceLabel = hasMultiplePrices
    ? format(t.price.from, { price: formatAud(minPrice) })
    : formatAud(minPrice);

  return {
    minPrice,
    hasMultiplePrices,
    priceLabel,
    compareAtPrice,
  };
}
