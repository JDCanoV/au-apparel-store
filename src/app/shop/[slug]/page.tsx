import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { BackLink } from "@/components/product/BackLink";
import { ProductColorView } from "@/components/product/ProductColorView";
import { getCartItemCount } from "@/lib/cart";
import { getDb } from "@/lib/db";
import {
  inventory,
  productImages,
  products,
  shippingZones,
  variants,
} from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { format } from "@/lib/i18n/format";
import { productMessages } from "@/lib/i18n/messages/product";
import { getLocale } from "@/lib/i18n/server";
import { freeShippingNudge } from "@/lib/money";
import { getProductColorData } from "@/lib/product-colors";
import { resolveShippingZone } from "@/lib/shipping";
import { getStoreSettings } from "@/lib/store-settings";
import { buildWhatsAppLink } from "@/lib/whatsapp";

function renderShippingNudgeText(text: string, savingText: string | null) {
  const highlights = savingText
    ? ["FREE", "GRATIS", savingText]
    : ["FREE", "GRATIS"];
  const pattern = new RegExp(
    `(${highlights.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "g",
  );

  return text.split(pattern).map((part, index) =>
    highlights.includes(part) ? (
      <span key={index} className="font-semibold text-accent">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export const revalidate = 30;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isDbConfigured) {
    return { title: "Product" };
  }

  const db = getDb();
  const [product] = await db
    .select({ title: products.title })
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.status, "active")))
    .limit(1);

  if (!product) {
    return { title: "Product Not Found" };
  }

  return {
    title: product.title,
  };
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ color?: string }>;
}) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const colorQuery = resolvedSearchParams?.color;
  const parsedColor = colorQuery ? z.string().uuid().safeParse(colorQuery) : null;
  const initialColorId = parsedColor?.success ? parsedColor.data : undefined;

  if (!isDbConfigured) {
    notFound();
  }

  const db = getDb();

  // 1. Fetch active product by slug
  const [product] = await db
    .select({
      id: products.id,
      slug: products.slug,
      title: products.title,
      description: products.description,
      status: products.status,
    })
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.status, "active")))
    .limit(1);

  if (!product) {
    notFound();
  }

  // 2. Fetch active variants ordered by position with stock
  const variantRows = await db
    .select({
      id: variants.id,
      title: variants.title,
      sku: variants.sku,
      priceCents: variants.price_cents,
      compareAtCents: variants.compare_at_price_cents,
      position: variants.position,
      status: variants.status,
      trackInventory: variants.track_inventory,
      allowBackorder: variants.allow_backorder,
      stockAvailable: inventory.stock_available,
    })
    .from(variants)
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(and(eq(variants.product_id, product.id), eq(variants.status, "active")))
    .orderBy(variants.position, variants.created_at);

  // 3. Fetch images ordered by position
  const images = await db
    .select({
      id: productImages.id,
      storagePath: productImages.storage_path,
      altText: productImages.alt_text,
      position: productImages.position,
    })
    .from(productImages)
    .where(eq(productImages.product_id, product.id))
    .orderBy(productImages.position, productImages.created_at);

  // 4-8. Color data, settings, FX rates, locale, cart count & active shipping zones
  const [colorData, storeSettings, rates, locale, cartCount, activeZones] =
    await Promise.all([
      getProductColorData(db, product.id),
      getStoreSettings(),
      getFxRates(),
      getLocale(),
      getCartItemCount(),
      db
        .select({
          id: shippingZones.id,
          name: shippingZones.name,
          countries: shippingZones.countries,
          is_rest_of_world: shippingZones.is_rest_of_world,
          standard_cents: shippingZones.standard_cents,
          is_active: shippingZones.is_active,
        })
        .from(shippingZones)
        .where(eq(shippingZones.is_active, true)),
    ]);

  const t = productMessages[locale];
  const auZone = resolveShippingZone(activeZones, "AU");
  const nudge = freeShippingNudge(cartCount, auZone?.standard_cents ?? 0);
  const nudgeText = format(t.shippingNudge[nudge.key], nudge.params);

  let whatsAppLink: string | null = null;
  if (storeSettings?.whatsapp_number) {
    try {
      whatsAppLink = buildWhatsAppLink(
        storeSettings.whatsapp_number,
        format(t.whatsapp.message, { title: product.title }),
      );
    } catch {
      whatsAppLink = null;
    }
  }

  return (
    <div className="space-y-4">
      <BackLink label={t.back} />

      {/* Breadcrumb chico: Shop / <titulo> */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-muted">
        <Link href="/shop" className="hover:text-ink transition-colors">
          {t.breadcrumb.shop}
        </Link>
        <span aria-hidden="true" className="text-line">/</span>
        <span className="font-medium text-ink truncate" aria-current="page">
          {product.title}
        </span>
      </nav>

      <ProductColorView
        productTitle={product.title}
        images={images}
        variants={variantRows}
        colorData={colorData}
        rates={rates}
        t={t}
        initialColorId={initialColorId}
        header={
          <div className="space-y-2">
            <h1 className="font-display text-2xl lg:text-3xl font-medium uppercase tracking-wide text-ink">
              {product.title}
            </h1>
          </div>
        }
      >
        <div className="flex items-start gap-2.5 rounded-md border border-accent/30 bg-accent/10 px-4 py-3 text-sm leading-relaxed text-ink">
          <svg
            className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.75}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
            <path d="M15 18H9" />
            <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
            <circle cx="17" cy="18" r="2" />
            <circle cx="7" cy="18" r="2" />
          </svg>
          <p className="min-w-0">
            {renderShippingNudgeText(nudgeText, nudge.savingText)}
          </p>
        </div>

        {whatsAppLink && (
          <a
            href={whatsAppLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-brand py-3 px-4 text-center text-sm font-medium text-brand transition-colors hover:bg-brand/5"
          >
            <svg
              className="h-4 w-4 fill-current shrink-0"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.842-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
            </svg>
            <span>{t.whatsapp.askOnWhatsApp}</span>
          </a>
        )}

        {/* Acordeones con <details>: Description y Shipping & payment */}
        <div className="border-t border-line divide-y divide-line pt-2">
          <details className="group py-4" open>
            <summary className="flex cursor-pointer items-center justify-between font-display text-xs font-medium uppercase tracking-wider text-ink list-none min-h-[44px]">
              <span>{t.details.descriptionTitle}</span>
              <span className="text-muted transition-transform duration-200 group-open:rotate-180">
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </span>
            </summary>
            <div className="pt-2 text-sm text-muted whitespace-pre-line leading-relaxed">
              {product.description || t.details.noDescription}
            </div>
          </details>

          <details className="group py-4">
            <summary className="flex cursor-pointer items-center justify-between font-display text-xs font-medium uppercase tracking-wider text-ink list-none min-h-[44px]">
              <span>{t.details.shippingPaymentTitle}</span>
              <span className="text-muted transition-transform duration-200 group-open:rotate-180">
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </span>
            </summary>
            <div className="pt-2 text-sm text-muted leading-relaxed">
              {t.details.shippingPaymentContent}
            </div>
          </details>
        </div>
      </ProductColorView>
    </div>
  );
}
