import Image from "next/image";
import Link from "next/link";

import type { FxRates } from "../lib/fx";
import { format } from "../lib/i18n/format";
import { shopMessages, type ShopMessages } from "../lib/i18n/messages/shop";
import { getLocale } from "../lib/i18n/server";
import { formatAud } from "../lib/money";
import { publicImageUrl } from "../lib/product-images";
import { ReferencePrice } from "./ReferencePrice";

export interface ProductVariantItem {
  variantId?: string;
  id?: string;
  sku?: string;
  title?: string;
  priceCents: number;
  compareAtCents?: number | null;
  stockAvailable?: number | null;
  trackInventory: boolean;
  allowBackorder: boolean;
}

export interface ProductCardData {
  id: string;
  slug: string;
  title: string;
  publishedAt?: Date | string | null;
  primaryImage?: { storagePath: string; altText: string | null } | null;
  variants: ProductVariantItem[];
}

export interface ProductCardProps {
  product: ProductCardData;
  rates: FxRates | null;
  t?: ShopMessages;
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

  const minVariant = variants.find((v) => v.priceCents === minPrice);
  const compareAtPrice =
    minVariant?.compareAtCents && minVariant.compareAtCents > minPrice
      ? minVariant.compareAtCents
      : !hasMultiplePrices
        ? (variants.find((v) => (v.compareAtCents ?? 0) > minPrice)
            ?.compareAtCents ?? null)
        : null;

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

export async function ProductCard({ product, rates, t }: ProductCardProps) {
  const messages = t ?? shopMessages[await getLocale()];

  const soldOut = isProductSoldOut(product.variants);
  const isNew = !soldOut && isProductNew(product.publishedAt);

  const { minPrice, priceLabel, compareAtPrice } = getProductCardPrice(
    product.variants,
    messages,
  );

  const initial = (product.title.trim()[0] ?? "A").toUpperCase();
  const hasImage = Boolean(product.primaryImage?.storagePath?.trim());

  return (
    <article className="group flex flex-col text-center">
      <Link
        href={`/shop/${product.slug}`}
        className="flex flex-col items-center rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {/* Contenedor de imagen 3:4 */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-surface">
          {/* Badge arriba a la derecha */}
          {soldOut ? (
            <span className="absolute top-2.5 right-2.5 z-10 rounded-full bg-neutral-200 px-2.5 py-0.5 text-xs font-medium tracking-wide text-ink">
              {messages.badges.soldOut}
            </span>
          ) : isNew ? (
            <span className="absolute top-2.5 right-2.5 z-10 rounded-full bg-brand px-2.5 py-0.5 text-xs font-medium tracking-wide text-white">
              {messages.badges.new}
            </span>
          ) : null}

          {/* Imagen 3:4 o bloque con inicial font-logo */}
          {hasImage ? (
            <Image
              src={publicImageUrl(product.primaryImage!.storagePath)}
              alt={product.primaryImage!.altText || product.title}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, 300px"
              className="object-cover transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:group-hover:scale-100 motion-reduce:transition-none"
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center bg-surface select-none"
              aria-hidden="true"
            >
              <span className="font-logo text-6xl text-brand font-medium sm:text-7xl">
                {initial}
              </span>
            </div>
          )}
        </div>

        {/* Debajo, centrado: título en MAYÚSCULAS 12-13px tracking, precio en text-muted */}
        <div className="mt-3 flex w-full flex-col items-center gap-1">
          <h2 className="line-clamp-2 text-[12px] font-medium uppercase tracking-[0.12em] text-ink sm:text-[13px]">
            {product.title}
          </h2>
          <div className="flex items-center justify-center gap-1.5 text-xs text-muted">
            <span>{priceLabel}</span>
            {compareAtPrice && compareAtPrice > minPrice && (
              <span className="text-neutral-400 line-through">
                {formatAud(compareAtPrice)}
              </span>
            )}
          </div>
          {minPrice > 0 && (
            <ReferencePrice
              cents={minPrice}
              rates={rates}
              className="mt-0.5 text-[11px] text-muted"
            />
          )}
        </div>
      </Link>
    </article>
  );
}

export default ProductCard;
