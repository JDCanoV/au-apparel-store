import Image from "next/image";
import Link from "next/link";

import { ReferencePrice } from "@/components/ReferencePrice";
import type { FxRates } from "@/lib/fx";
import { format } from "@/lib/i18n/format";
import { shopMessages, type ShopMessages } from "@/lib/i18n/messages/shop";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import {
  getProductCardPrice,
  isProductNew,
  isProductSoldOut,
  type ProductCardData,
} from "@/lib/product-card";

export type { ProductCardData };
import { publicImageUrl } from "@/lib/product-images";

export interface ProductCardProps {
  product: ProductCardData;
  rates: FxRates | null;
  t?: ShopMessages;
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
  const onSale = Boolean(compareAtPrice && compareAtPrice > minPrice);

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
            <span className={onSale ? "text-[13px] font-semibold text-ink" : undefined}>
              {priceLabel}
            </span>
            {onSale && (
              <span className="text-[11px] text-subtle line-through">
                {formatAud(compareAtPrice!)}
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
          {product.colors && product.colors.length > 0 && (
            <div
              className="mt-2 flex items-center justify-center gap-1.5"
              aria-label={
                product.colors.length === 1
                  ? (messages.colorsAvailableSingle ??
                    format(messages.colorsAvailable, { count: 1 }))
                  : format(messages.colorsAvailable, { count: product.colors.length })
              }
            >
              {product.colors.slice(0, 4).map((c) => (
                <span
                  key={c.id}
                  className="h-4 w-4 rounded-full border border-black/20"
                  style={{ backgroundColor: c.hex ?? "#E5E5E5" }}
                  aria-hidden="true"
                />
              ))}
              {product.colors.length > 4 && (
                <span className="text-[11px] font-medium leading-none text-muted" aria-hidden="true">
                  +{product.colors.length - 4}
                </span>
              )}
            </div>
          )}
        </div>
      </Link>
    </article>
  );
}

export default ProductCard;
