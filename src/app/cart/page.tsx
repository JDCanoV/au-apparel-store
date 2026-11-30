import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { eq, inArray } from "drizzle-orm";

import { CartItemControls } from "@/components/CartItemControls";
import { TransferCheckoutForm } from "@/components/TransferCheckoutForm";
import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { getDb } from "@/lib/db";
import { productImages, shippingZones, variants } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { cartMessages } from "@/lib/i18n/messages/cart";
import { checkoutMessages } from "@/lib/i18n/messages/checkout";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import { publicImageUrl } from "@/lib/product-images";
import { getStoreSettings } from "@/lib/store-settings";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: cartMessages[locale].title,
  };
}

// El carrito depende de la cookie del visitante: nunca debe prerenderizarse.
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const locale = await getLocale();
  const t = cartMessages[locale];
  const checkoutT = checkoutMessages[locale];

  if (!isDbConfigured) {
    return (
      <div className="rounded-md border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
        {t.dbNotConfigured}
      </div>
    );
  }

  const cart = await getExistingCart();
  const lines = cart ? await getCartDetailed(cart.id) : [];

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-md py-16 text-center space-y-4">
        <h1 className="font-display text-xl uppercase tracking-widest text-ink sm:text-2xl">
          {t.empty.title}
        </h1>
        <p className="text-sm text-muted">{t.empty.description}</p>
        <div className="pt-4">
          <Link
            href="/shop"
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-6 py-3 text-sm font-medium text-white transition hover:bg-brand-hover"
          >
            {t.empty.continueShopping}
          </Link>
        </div>
      </div>
    );
  }

  const db = getDb();
  const variantIds = lines.map((l) => l.variantId);

  const [zones, rates, settings, variantRows] = await Promise.all([
    db
      .select({
        id: shippingZones.id,
        name: shippingZones.name,
        countries: shippingZones.countries,
        is_rest_of_world: shippingZones.is_rest_of_world,
        standard_cents: shippingZones.standard_cents,
        express_cents: shippingZones.express_cents,
        is_active: shippingZones.is_active,
      })
      .from(shippingZones)
      .where(eq(shippingZones.is_active, true)),
    getFxRates(),
    getStoreSettings(),
    variantIds.length > 0
      ? db
          .select({ variantId: variants.id, productId: variants.product_id })
          .from(variants)
          .where(inArray(variants.id, variantIds))
      : Promise.resolve([]),
  ]);

  const pickupAddress = settings?.pickup_address?.trim() || null;

  const variantToProduct = new Map(
    variantRows.map((v) => [v.variantId, v.productId]),
  );
  const productIds = Array.from(new Set(variantRows.map((v) => v.productId)));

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

  const subtotalCents = lines.reduce(
    (sum, line) => sum + line.unitPriceCents * line.quantity,
    0,
  );
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="mx-auto max-w-6xl pb-12">
      {/* Título en MAYÚSCULAS centrado */}
      <h1 className="mb-8 text-center font-display text-xl uppercase tracking-widest text-ink sm:mb-12 sm:text-2xl">
        {t.title}
      </h1>

      {/* Desktop: 2 columnas (items a la izquierda, resumen sticky a la derecha con subtotal, ReferencePrice, nota de GST y checkout). Móvil: apilado */}
      <div className="items-start lg:grid lg:grid-cols-12 lg:gap-12">
        {/* Columna izquierda: Items */}
        <div className="lg:col-span-7">
          <ul className="divide-y divide-line border-t border-b border-line">
            {lines.map((line) => {
              const productId = variantToProduct.get(line.variantId);
              const primaryImage = productId
                ? primaryImages.get(productId)
                : undefined;

              return (
                <li
                  key={line.itemId}
                  className="flex items-start gap-4 py-5"
                >
                  {/* Miniatura 3:4 chica (portada o bloque bg-surface) */}
                  <div className="relative aspect-3/4 w-20 shrink-0 overflow-hidden rounded-md bg-surface sm:w-24">
                    {primaryImage ? (
                      <Image
                        src={publicImageUrl(primaryImage.storagePath)}
                        alt={primaryImage.altText || line.productTitle}
                        fill
                        sizes="(max-width: 640px) 80px, 96px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-muted">
                        <svg
                          className="h-6 w-6 stroke-1 text-muted/60"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
                          />
                        </svg>
                        <span className="text-[10px] text-muted">
                          {t.items.noImage}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Info y controles */}
                  <div className="flex flex-1 flex-col justify-between self-stretch min-w-0">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-sm font-medium text-ink truncate">
                          {line.productTitle}
                        </h2>
                        <span className="shrink-0 text-sm font-semibold text-ink">
                          {formatAud(line.unitPriceCents * line.quantity)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {line.variantTitle} · SKU {line.sku}
                      </p>
                      {line.quantity > 1 && (
                        <p className="mt-0.5 text-[11px] text-muted">
                          {formatAud(line.unitPriceCents)} {t.items.each}
                        </p>
                      )}
                    </div>

                    <div className="mt-4">
                      <CartItemControls
                        itemId={line.itemId}
                        quantity={line.quantity}
                        productTitle={line.productTitle}
                        variantTitle={line.variantTitle}
                        labels={{
                          remove: t.items.remove,
                          removeAria: t.items.removeAria,
                          decreaseQuantity: t.items.decreaseQuantity,
                          increaseQuantity: t.items.increaseQuantity,
                          quantityAria: t.items.quantityAria,
                        }}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Columna derecha: Resumen sticky y Formulario de checkout */}
        <div className="mt-10 lg:mt-0 lg:col-span-5 lg:sticky lg:top-8">
          <TransferCheckoutForm
            zones={zones}
            subtotalCents={subtotalCents}
            itemCount={itemCount}
            pickupAddress={pickupAddress}
            gstRegistered={settings?.gst_registered ?? false}
            rates={rates}
            t={checkoutT}
            locale={locale}
          />
        </div>
      </div>
    </div>
  );
}
