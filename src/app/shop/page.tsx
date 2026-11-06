import type { Metadata } from "next";
import { eq, inArray } from "drizzle-orm";

import { ProductCard, type ProductCardData } from "@/components/ProductCard";
import { getDb } from "@/lib/db";
import { inventory, productImages, products, variants } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { shopMessages } from "@/lib/i18n/messages/shop";
import { getLocale } from "@/lib/i18n/server";

// ISR corto: el precio/stock se refresca cada 30s; la validación final
// ocurre igual en el servidor al hacer checkout.
export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = shopMessages[locale];
  return {
    title: t.title,
  };
}

export default async function ShopPage() {
  const locale = await getLocale();
  const t = shopMessages[locale];

  if (!isDbConfigured) {
    return (
      <SetupNotice
        title={t.setup.dbNotConfiguredTitle}
        description={t.setup.dbNotConfiguredDesc}
      />
    );
  }

  const db = getDb();
  const rates = await getFxRates();
  const rows = await db
    .select({
      productId: products.id,
      productSlug: products.slug,
      productTitle: products.title,
      publishedAt: products.published_at,
      variantId: variants.id,
      variantTitle: variants.title,
      sku: variants.sku,
      priceCents: variants.price_cents,
      compareAtCents: variants.compare_at_price_cents,
      stockAvailable: inventory.stock_available,
      trackInventory: variants.track_inventory,
      allowBackorder: variants.allow_backorder,
    })
    .from(products)
    .innerJoin(variants, eq(variants.product_id, products.id))
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(eq(products.status, "active"))
    .orderBy(products.title, variants.position);

  if (rows.length === 0) {
    return (
      <SetupNotice
        title={t.setup.emptyTitle}
        description={t.setup.emptyDesc}
      />
    );
  }

  const productIds = Array.from(new Set(rows.map((r) => r.productId)));

  const imageRows =
    productIds.length > 0
      ? await db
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
          )
      : [];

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

  const grouped = new Map<string, ProductCardData>();
  for (const row of rows) {
    let entry = grouped.get(row.productId);
    if (!entry) {
      entry = {
        id: row.productId,
        slug: row.productSlug,
        title: row.productTitle,
        publishedAt: row.publishedAt,
        primaryImage: primaryImages.get(row.productId),
        variants: [],
      };
      grouped.set(row.productId, entry);
    }
    entry.variants.push({
      variantId: row.variantId,
      sku: row.sku,
      title: row.variantTitle,
      priceCents: row.priceCents,
      compareAtCents: row.compareAtCents,
      stockAvailable: row.stockAvailable,
      trackInventory: row.trackInventory,
      allowBackorder: row.allowBackorder,
    });
  }

  const productList = Array.from(grouped.values());

  return (
    <div className="space-y-8 pb-12">
      {/* Encabezado centrado en MAYÚSCULAS con tracking amplio */}
      <div className="space-y-2 py-4 text-center sm:py-6">
        <h1 className="font-display text-xs font-medium uppercase tracking-[0.25em] text-ink sm:text-sm">
          {t.title}
        </h1>
        <p className="mx-auto max-w-md text-xs text-muted sm:text-sm">
          {t.subtitle}
        </p>
        <p className="text-[11px] tracking-wide text-muted">
          {t.referenceNotice}
        </p>
      </div>

      {/* Grilla responsive: 2 columnas móvil, 3 tablet, 4 desktop */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {productList.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            rates={rates}
            t={t}
          />
        ))}
      </div>
    </div>
  );
}

function SetupNotice({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-md border border-line bg-surface p-6 text-center text-ink">
      <h2 className="text-sm font-medium uppercase tracking-wider text-ink">
        {title}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-xs text-muted">{description}</p>
    </div>
  );
}
