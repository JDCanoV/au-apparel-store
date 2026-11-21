import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { ProductCard } from "@/components/ProductCard";
import { ScrollActiveIntoView } from "@/components/ScrollActiveIntoView";
import { categoryDisplayName } from "@/lib/admin-categories";
import {
  countActiveProducts,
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
import { getPaginationItems, getPaginationRangeInfo } from "@/lib/pagination";

export const SHOP_PAGE_SIZE = 24;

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

const pageParamSchema = z.coerce.number().int().min(1);

/** Página de ?page= validada con zod; entero >= 1; inválido o ausente -> 1. */
function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return 1;
  const parsed = pageParamSchema.safeParse(raw);
  return parsed.success ? parsed.data : 1;
}

/** Construye la URL de paginación conservando la categoría y manteniendo limpia la página 1. */
function buildPageUrl(page: number, categorySlug?: string): string {
  const params = new URLSearchParams();
  if (categorySlug) {
    params.set("category", categorySlug);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const qs = params.toString();
  return qs ? `/shop?${qs}` : "/shop";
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
  let baseTitle = t.title;
  if (slug) {
    const activeCategory = await getActiveCategoryBySlug(slug);
    if (activeCategory) {
      baseTitle = categoryDisplayName(activeCategory, locale);
    }
  }

  const page = parsePageParam(resolvedParams.page);
  const title =
    page > 1
      ? `${baseTitle} — ${format(t.pagination.pageTitle, { page })}`
      : baseTitle;

  return {
    title,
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
  const requestedPage = parsePageParam(resolvedParams.page);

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

  const categorySlugForFilter = activeCategory ? activeCategory.slug : undefined;

  // Pedir countActiveProducts y los productos en paralelo
  const initialOffset = (requestedPage - 1) * SHOP_PAGE_SIZE;
  const [totalProducts, initialProductList] = await Promise.all([
    countActiveProducts({ categorySlug: categorySlugForFilter }),
    getActiveProductCards({
      limit: SHOP_PAGE_SIZE,
      offset: initialOffset,
      categorySlug: categorySlugForFilter,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalProducts / SHOP_PAGE_SIZE));
  let currentPage = requestedPage;
  let productList = initialProductList;

  // Si N es mayor que la última página, muestra la última en vez de una página vacía
  if (requestedPage > totalPages) {
    currentPage = totalPages;
    const lastPageOffset = (totalPages - 1) * SHOP_PAGE_SIZE;
    productList = await getActiveProductCards({
      limit: SHOP_PAGE_SIZE,
      offset: lastPageOffset,
      categorySlug: categorySlugForFilter,
    });
  }

  const isAllActive = !activeCategory && !categoryNotFound;
  const pageTitle = activeCategory
    ? categoryDisplayName(activeCategory, locale)
    : t.title;

  const chips = categories.some((c) => c.slug === activeCategory?.slug)
    ? categories
    : activeCategory
      ? [...categories, activeCategory]
      : categories;

  const paginationItems = getPaginationItems(currentPage, totalPages);
  const rangeInfo = getPaginationRangeInfo(
    currentPage,
    SHOP_PAGE_SIZE,
    totalProducts,
  );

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
        <>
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

          {/* Texto chico: "Mostrando 25-48 de 73 productos" */}
          {totalProducts > 0 ? (
            <div className="pt-2 text-center text-xs text-muted">
              <p>
                {format(t.pagination.showingRange, {
                  from: rangeInfo.from,
                  to: rangeInfo.to,
                  total: totalProducts,
                })}
              </p>
            </div>
          ) : null}

          {/* Navegación de páginas SOLO si hay más de una */}
          {totalPages > 1 ? (
            <nav
              aria-label={t.pagination.navAriaLabel}
              className="mt-6 flex flex-col items-center gap-4 sm:mt-8"
            >
              {/* Vista móvil compacta: Anterior / "Página 2 de 5" / Siguiente */}
              <div className="flex w-full items-center justify-between sm:hidden">
                {currentPage > 1 ? (
                  <Link
                    href={buildPageUrl(currentPage - 1, categorySlugForFilter)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {t.pagination.previous}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line/50 bg-surface/50 px-4 py-2 text-xs font-medium uppercase tracking-wider text-muted opacity-40 select-none"
                  >
                    {t.pagination.previous}
                  </span>
                )}

                <span className="text-xs text-muted">
                  {format(t.pagination.pageOf, {
                    current: currentPage,
                    total: totalPages,
                  })}
                </span>

                {currentPage < totalPages ? (
                  <Link
                    href={buildPageUrl(currentPage + 1, categorySlugForFilter)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {t.pagination.next}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line/50 bg-surface/50 px-4 py-2 text-xs font-medium uppercase tracking-wider text-muted opacity-40 select-none"
                  >
                    {t.pagination.next}
                  </span>
                )}
              </div>

              {/* Vista tablet y desktop: Anterior, números con ..., Siguiente */}
              <div className="hidden sm:flex sm:items-center sm:gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={buildPageUrl(currentPage - 1, categorySlugForFilter)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {t.pagination.previous}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line/50 bg-surface/50 px-4 py-2 text-xs font-medium uppercase tracking-wider text-muted opacity-40 select-none"
                  >
                    {t.pagination.previous}
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  {paginationItems.map((item, idx) => {
                    if (item === "...") {
                      return (
                        <span
                          key={`ellipsis-${idx}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-xs text-muted select-none"
                          aria-hidden="true"
                        >
                          &hellip;
                        </span>
                      );
                    }

                    const isCurrent = item === currentPage;
                    return (
                      <Link
                        key={item}
                        href={buildPageUrl(item, categorySlugForFilter)}
                        aria-current={isCurrent ? "page" : undefined}
                        aria-label={format(t.pagination.page, { page: item })}
                        className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                          isCurrent
                            ? "bg-brand text-white"
                            : "border border-line bg-surface text-ink hover:border-brand/40"
                        }`}
                      >
                        {item}
                      </Link>
                    );
                  })}
                </div>

                {currentPage < totalPages ? (
                  <Link
                    href={buildPageUrl(currentPage + 1, categorySlugForFilter)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {t.pagination.next}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line/50 bg-surface/50 px-4 py-2 text-xs font-medium uppercase tracking-wider text-muted opacity-40 select-none"
                  >
                    {t.pagination.next}
                  </span>
                )}
              </div>
            </nav>
          ) : null}
        </>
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
