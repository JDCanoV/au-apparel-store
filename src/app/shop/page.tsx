import { eq } from "drizzle-orm";

import { AddToCartButton } from "@/components/AddToCartButton";
import { ReferencePrice } from "@/components/ReferencePrice";
import { getDb } from "@/lib/db";
import { inventory, products, variants } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { formatAud } from "@/lib/money";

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

  const grouped = new Map<string, { title: string; variants: VariantRow[] }>();
  for (const row of rows) {
    const entry = grouped.get(row.productId) ?? { title: row.productTitle, variants: [] };
    entry.variants.push(row);
    grouped.set(row.productId, entry);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Shop</h1>
        <p className="text-sm text-neutral-500">Precios en AUD con GST incluido.</p>
        <p className="text-xs text-neutral-500">Referencia aproximada. Se cobra en AUD.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {[...grouped.entries()].map(([productId, product]) => (
          <article key={productId} className="rounded border border-neutral-200 bg-white p-5">
            <h2 className="mb-4 font-medium">{product.title}</h2>
            <ul className="space-y-3">
              {product.variants.map((v) => {
                const soldOut =
                  v.trackInventory && !v.allowBackorder && (v.stockAvailable ?? 0) <= 0;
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
                        <span className="font-semibold">{formatAud(v.priceCents)}</span>
                        {v.compareAtCents && v.compareAtCents > v.priceCents && (
                          <span className="ml-2 text-xs text-neutral-400 line-through">
                            {formatAud(v.compareAtCents)}
                          </span>
                        )}
                      </p>
                      <ReferencePrice cents={v.priceCents} rates={rates} />
                    </div>
                    <AddToCartButton variantId={v.variantId} disabled={soldOut} />
                  </li>
                );
              })}
            </ul>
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
