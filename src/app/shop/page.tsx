import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { ProductCard } from "@/components/ProductCard";
import { ScrollActiveIntoView } from "@/components/ScrollActiveIntoView";
import { categoryDisplayName } from "@/lib/admin-categories";
import {
  getActiveCategoryBySlug,
  getActiveProductCards,
  getShopCategories,
  type ShopCategory,
} from "@/lib/catalog";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { format } from "@/lib/i18n/format";
import { shopMessages } from "@/lib/i18n/messages/shop";
import { getLocale } from "@/lib/i18n/server";

// ISR corto: el precio/stock se refresca cada 30s; la validación final
// ocurre igual en el servidor al hacer checkout.
export const revalidate = 30;

const categorySlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9-]+$/);

/** Slug de ?category= validado; invalido o ausente -> undefined. */
function parseCategoryParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = categorySlugSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

interface ShopPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata({
  searchParams,
}: ShopPageProps): Promise<Metadata> {
  const locale = await getLocale();
  const t = shopMessages[locale];
  const resolvedParams = await searchParams;

  const slug = parseCategoryParam(resolvedParams.category);
  if (slug) {
    const activeCategory = await getActiveCategoryBySlug(slug);
    if (activeCategory) {
      return {
        title: categoryDisplayName(activeCategory, locale),
      };
    }
  }

  return {
    title: t.title,
  };
}

export default async function ShopPage({ searchParams }: ShopPageProps) {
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

  const resolvedParams = await searchParams;
  const requestedSlug = parseCategoryParam(resolvedParams.category);

  const [categories, rates] = await Promise.all([
    getShopCategories(),
    getFxRates(),
  ]);

  let activeCategory: ShopCategory | null = null;
  let categoryNotFound = false;

  if (requestedSlug) {
    activeCategory = categories.find((c) => c.slug === requestedSlug) ?? null;
    if (!activeCategory) {
      const existingActive = await getActiveCategoryBySlug(requestedSlug);
      if (existingActive) {
        activeCategory = existingActive;
      } else {
        categoryNotFound = true;
      }
    }
  }

  const productList = await getActiveProductCards({
    categorySlug: activeCategory ? activeCategory.slug : undefined,
  });

  const isAllActive = !activeCategory && !categoryNotFound;
  const pageTitle = activeCategory
    ? categoryDisplayName(activeCategory, locale)
    : t.title;

  const chips = categories.some((c) => c.slug === activeCategory?.slug)
    ? categories
    : activeCategory
      ? [...categories, activeCategory]
      : categories;

  return (
    <div className="space-y-8 pb-12">
      {/* Encabezado centrado en MAYÚSCULAS con tracking amplio */}
      <div className="space-y-2 py-4 text-center sm:py-6">
        <h1 className="font-display text-xs font-medium uppercase tracking-[0.25em] text-ink sm:text-sm">
          {pageTitle}
        </h1>
        <p className="mx-auto max-w-md text-xs text-muted sm:text-sm">
          {t.subtitle}
        </p>
        <p className="text-[11px] tracking-wide text-muted">
          {t.referenceNotice}
        </p>
      </div>

      {/* Fila de chips/pills de categorías con scroll horizontal y snap en móvil */}
      {chips.length > 0 ? (
        <nav
          aria-label={t.categoriesNavAriaLabel}
          className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1.5 snap-x snap-proximity scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0"
        >
          <ScrollActiveIntoView activeKey={activeCategory?.slug ?? ""} />
          <Link
            href="/shop"
            className={`inline-flex min-h-[44px] shrink-0 snap-start items-center justify-center rounded-full px-5 py-2 text-xs font-medium uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              isAllActive
                ? "bg-brand text-white"
                : "border border-line bg-surface text-ink hover:border-brand/40"
            }`}
            aria-current={isAllActive ? "page" : undefined}
          >
            {t.allCategories}
          </Link>

          {chips.map((cat) => {
            const isSelected = activeCategory?.slug === cat.slug;
            return (
              <Link
                key={cat.id || cat.slug}
                href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                className={`inline-flex min-h-[44px] shrink-0 snap-start items-center justify-center rounded-full px-5 py-2 text-xs font-medium uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  isSelected
                    ? "bg-brand text-white"
                    : "border border-line bg-surface text-ink hover:border-brand/40"
                }`}
                aria-current={isSelected ? "page" : undefined}
              >
                {categoryDisplayName(cat, locale)}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {/* Aviso si la categoría pedida no existe o está oculta */}
      {categoryNotFound ? (
        <div className="rounded-md border border-line bg-surface px-4 py-3 text-center text-xs text-muted">
          {t.categoryNotFoundNotice}
        </div>
      ) : null}

      {/* Estado vacío o Grilla de productos */}
      {productList.length === 0 ? (
        activeCategory ? (
          <div className="rounded-md border border-line bg-surface p-8 text-center text-ink sm:p-12">
            <h2 className="font-display text-sm font-medium uppercase tracking-wider text-ink">
              {t.emptyCategoryTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-xs text-muted">
              {format(t.emptyCategoryDesc, {
                category: categoryDisplayName(activeCategory, locale),
              })}
            </p>
            <div className="mt-6">
              <Link
                href="/shop"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-6 py-2.5 text-xs font-medium uppercase tracking-wider text-brand transition-colors hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {t.viewAllProducts}
              </Link>
            </div>
          </div>
        ) : (
          <SetupNotice
            title={t.setup.emptyTitle}
            description={t.setup.emptyDesc}
          />
        )
      ) : (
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
      )}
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
