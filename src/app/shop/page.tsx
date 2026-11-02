import Image from "next/image";
import { eq, inArray } from "drizzle-orm";

import { AddToCartButton } from "@/components/AddToCartButton";
import { ReferencePrice } from "@/components/ReferencePrice";
import { getDb } from "@/lib/db";
import { inventory, productImages, products, variants } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { formatAud } from "@/lib/money";
import { publicImageUrl } from "@/lib/product-images";

// ISR corto: el precio/stock se refresca cada 30s; la validación final
// ocurre igual en el servidor al hacer checkout.
export const revalidate = 30;

export const metadata = { title: "Shop" };

interface VariantRow {
  productId: string;
  productTitle: string;
  variantId: string;
  variantTitle: string;
  sku: string;
  priceCents: number;
  compareAtCents: number | null;
  stockAvailable: number | null;
  trackInventory: boolean;
  allowBackorder: boolean;
}

export default async function ShopPage() {
  if (!isDbConfigured) {
    return (
      <SetupNotice
        title="Catálogo no disponible"
        description="Falta configurar DATABASE_URL en .env.local y aplicar la migración supabase/migrations/0001_init.sql."
      />
    );
  }

  const db = getDb();
  const rates = await getFxRates();
  const rows: VariantRow[] = await db
    .select({
      productId: products.id,
      productTitle: products.title,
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
        title="Sin productos"
        description="Aplicaste la migración pero la tabla products está vacía. Corré el seed de catálogo (pendiente) o cargá productos desde el admin."
      />
    );
  }

  const productIds = Array.from(new Set(rows.map((r) => r.productId)));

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

  const grouped = new Map<
    string,
    {
      title: string;
      primaryImage?: { storagePath: string; altText: string | null };
      variants: VariantRow[];
    }
  >();
  for (const row of rows) {
    const entry = grouped.get(row.productId) ?? {
      title: row.productTitle,
      primaryImage: primaryImages.get(row.productId),
      variants: [],
    };
    entry.variants.push(row);
    grouped.set(row.productId, entry);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Shop</h1>
        <p className="text-sm text-neutral-500">
          Precios en AUD con GST incluido.
        </p>
        <p className="text-xs text-neutral-500">
          Referencia aproximada. Se cobra en AUD.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        {[...grouped.entries()].map(([productId, product]) => (
          <article
            key={productId}
            className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-xs"
          >
            {/* Foto del producto o placeholder neutro */}
            <div className="relative aspect-4/3 w-full bg-neutral-100 overflow-hidden">
              {product.primaryImage ? (
                <Image
                  src={publicImageUrl(product.primaryImage.storagePath)}
                  alt={product.primaryImage.altText || product.title}
                  fill
                  sizes="(max-width: 640px) 100vw, 50vw"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-neutral-400">
                  <svg
                    className="h-9 w-9 text-neutral-300"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
                    />
                  </svg>
                  <span className="text-xs font-medium">Sin imagen</span>
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col p-5">
              <h2 className="mb-4 font-medium">{product.title}</h2>
              <ul className="space-y-3">
                {product.variants.map((v) => {
                  const soldOut =
                    v.trackInventory &&
                    !v.allowBackorder &&
                    (v.stockAvailable ?? 0) <= 0;
                  return (
                    <li
                      key={v.variantId}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">{v.variantTitle}</p>
                        <p className="text-xs text-neutral-500">
                          SKU {v.sku}
                          {v.trackInventory && !v.allowBackorder
                            ? ` · ${soldOut ? "sin stock" : `${v.stockAvailable ?? 0} disponibles`}`
                            : ""}
                        </p>
                        <p className="mt-0.5">
                          <span className="font-semibold">
                            {formatAud(v.priceCents)}
                          </span>
                          {v.compareAtCents &&
                            v.compareAtCents > v.priceCents && (
                              <span className="ml-2 text-xs text-neutral-400 line-through">
                                {formatAud(v.compareAtCents)}
                              </span>
                            )}
                        </p>
                        <ReferencePrice cents={v.priceCents} rates={rates} />
                      </div>
                      <AddToCartButton
                        variantId={v.variantId}
                        disabled={soldOut}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function SetupNotice({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded border border-amber-300 bg-amber-50 p-5">
      <h1 className="font-medium text-amber-900">{title}</h1>
      <p className="mt-1 text-sm text-amber-800">{description}</p>
    </div>
  );
}
