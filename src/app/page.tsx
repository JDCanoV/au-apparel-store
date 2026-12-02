import type { Metadata } from "next";
import Link from "next/link";

import { ProductCard } from "@/components/ProductCard";
import { getActiveProductCards } from "@/lib/catalog";
import { getFxRates } from "@/lib/fx";
import { homeMessages } from "@/lib/i18n/messages/home";
import { shopMessages } from "@/lib/i18n/messages/shop";
import { getLocale } from "@/lib/i18n/server";

export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = homeMessages[locale];
  return {
    // El template "%s | María Antonia AU" del layout no aplica a la pagina del mismo segmento.
    title: { absolute: `María Antonia AU | ${t.meta.title}` },
    description: t.meta.description,
  };
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = homeMessages[locale];
  const tShop = shopMessages[locale];

  const rates = await getFxRates();
  const newInProducts = await getActiveProductCards({ limit: 8 });

  return (
    <div className="space-y-16 pb-12 sm:space-y-20 lg:space-y-24">
      {/* a) Hero */}
      <section className="relative flex min-h-[50vh] w-full flex-col items-center justify-center overflow-hidden rounded-md bg-brand px-6 py-16 text-center text-white sm:py-20 lg:min-h-[60vh] lg:py-24">
        {/* Detalle sutil: degradado CSS muy suave para dar profundidad sin usar imágenes */}
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.08)_0%,transparent_75%)]"
          aria-hidden="true"
        />

        <div className="relative z-10 flex max-w-3xl flex-col items-center space-y-4 sm:space-y-6">
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-white/80 sm:text-sm">
            {t.hero.kicker}
          </p>

          <h1 className="font-logo text-[40px] font-normal leading-[1.08] tracking-tight sm:text-5xl lg:text-[64px]">
            {t.hero.title}
          </h1>

          <p className="max-w-xl text-xs font-light tracking-wide text-white/90 sm:text-sm md:text-base">
            {t.hero.subtitle}
          </p>

          <div className="pt-2 sm:pt-4">
            <Link
              href="/shop"
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-white px-8 py-3 text-xs font-medium uppercase tracking-wider text-white transition-colors duration-200 hover:bg-white hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {t.hero.cta}
            </Link>
          </div>
        </div>
      </section>

      {/* b) "New in" / "Novedades" */}
      {newInProducts.length > 0 && (
        <section className="w-full space-y-8 sm:space-y-10">
          <div className="text-center">
            <h2 className="font-display text-xs font-medium uppercase tracking-[0.25em] text-ink sm:text-sm">
              {t.newIn.title}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {newInProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                rates={rates}
                t={tShop}
              />
            ))}
          </div>

          <div className="flex justify-center pt-2">
            <Link
              href="/shop"
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand px-8 py-3 text-xs font-medium uppercase tracking-wider text-brand transition-colors duration-200 hover:bg-brand hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {t.newIn.cta}
            </Link>
          </div>
        </section>
      )}

      {/* c) Franja de beneficios */}
      <section className="w-full rounded-md bg-surface p-6 sm:p-8 lg:p-10">
        <div className="grid grid-cols-2 gap-6 sm:gap-8 lg:grid-cols-4">
          {/* Beneficio 1: Pago por transferencia en AUD */}
          <div className="flex flex-col items-center space-y-2 text-center">
            <div className="flex h-10 w-10 items-center justify-center text-brand">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 21h18M3 10h18M5 10v11M9 10v11M15 10v11M19 10v11M12 3L2 8h20L12 3z"
                />
              </svg>
            </div>
            <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-ink sm:text-[13px]">
              {t.benefits.bankTransfer.title}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {t.benefits.bankTransfer.description}
            </p>
          </div>

          {/* Beneficio 2: Envíos a toda Australia */}
          <div className="flex flex-col items-center space-y-2 text-center">
            <div className="flex h-10 w-10 items-center justify-center text-brand">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375A1.125 1.125 0 012.25 17.625V6.375c0-.621.504-1.125 1.125-1.125h11.25c.621 0 1.125.504 1.125 1.125v4.5m-13.5 7.5h1.5m12 0a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0m3 0h1.875a1.125 1.125 0 001.125-1.125v-3.75a1.125 1.125 0 00-.33-.795l-2.67-2.67a1.125 1.125 0 00-.795-.33h-2.205"
                />
              </svg>
            </div>
            <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-ink sm:text-[13px]">
              {t.benefits.shipping.title}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {t.benefits.shipping.description}
            </p>
          </div>

          {/* Beneficio 3: Envío o recogida */}
          <div className="flex flex-col items-center space-y-2 text-center">
            <div className="flex h-10 w-10 items-center justify-center text-brand">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 14.25l6-6m4.5-3.75H4.5A2.25 2.25 0 002.25 6.75v12a2.25 2.25 0 002.25 2.25h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5zM9.75 9a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm6 6a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
                />
              </svg>
            </div>
            <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-ink sm:text-[13px]">
              {t.benefits.pickup.title}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {t.benefits.pickup.description}
            </p>
          </div>

          {/* Beneficio 4: Atención por WhatsApp */}
          <div className="flex flex-col items-center space-y-2 text-center">
            <div className="flex h-10 w-10 items-center justify-center text-brand">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a.75.75 0 01-.874-.874 5.98 5.98 0 011.057-3.035C4.37 15.656 3 13.926 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"
                />
              </svg>
            </div>
            <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-ink sm:text-[13px]">
              {t.benefits.whatsapp.title}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {t.benefits.whatsapp.description}
            </p>
          </div>
        </div>
      </section>

      {/* d) Banner editorial */}
      <section className="w-full overflow-hidden rounded-md border border-line bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {/* Columna 1: monograma grande en font-logo */}
          <div
            className="flex min-h-[240px] items-center justify-center bg-surface p-12 select-none sm:p-16 lg:min-h-[380px]"
            aria-hidden="true"
          >
            <span className="font-logo text-7xl font-normal tracking-tight text-brand sm:text-8xl lg:text-9xl">
              AU
            </span>
          </div>

          {/* Columna 2: texto + botón a /shop */}
          <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-16">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">
              {t.editorial.kicker}
            </p>

            <h2 className="mt-2 font-display text-lg font-medium tracking-tight text-ink sm:text-xl lg:text-2xl">
              {t.editorial.title}
            </h2>

            <p className="mt-4 text-xs leading-relaxed text-muted sm:text-sm">
              {t.editorial.description}
            </p>

            <div className="mt-6 sm:mt-8">
              <Link
                href="/shop"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-8 py-3 text-xs font-medium uppercase tracking-wider text-white transition-colors duration-200 hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {t.editorial.cta}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
