import type { Metadata } from "next";

import { ProductCard } from "@/components/ProductCard";
import { getActiveProductCards } from "@/lib/catalog";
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

  const rates = await getFxRates();
  const productList = await getActiveProductCards();

  if (productList.length === 0) {
    return (
      <SetupNotice
        title={t.setup.emptyTitle}
        description={t.setup.emptyDesc}
      />
    );
  }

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
