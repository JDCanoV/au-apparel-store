import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { inventory, productImages, products, variants } from "@/lib/db/schema";
import { format } from "@/lib/i18n/format";
import { adminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import {
  adminProductNewMessages,
  type AdminProductNewMessages,
} from "@/lib/i18n/messages/admin-product-new";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import { publicImageUrl } from "@/lib/product-images";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];
  return {
    title: t.meta.productsTitle,
  };
}

export const dynamic = "force-dynamic";

const statusParamSchema = z
  .enum(["all", "active", "draft", "archived"])
  .catch("all");

type StatusFilter = z.infer<typeof statusParamSchema>;

function SimpleStatusBadge({
  status,
  t,
}: {
  status: string;
  t: AdminProductNewMessages;
}) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
        {t.statusBadge.active}
      </span>
    );
  }
  if (status === "draft") {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
        {t.statusBadge.draft}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted border border-line">
      {t.statusBadge.archived}
    </span>
  );
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];
  const newProductT = adminProductNewMessages[locale];

  const resolvedParams = await searchParams;
  const rawStatus = typeof resolvedParams.status === "string" ? resolvedParams.status : undefined;
  const currentFilter = statusParamSchema.parse(rawStatus);

  const filterTabs: Array<{ label: string; value: StatusFilter }> = [
    { label: t.productsList.filters.all, value: "all" },
    { label: t.productsList.filters.active, value: "active" },
    { label: t.productsList.filters.draft, value: "draft" },
    { label: t.productsList.filters.archived, value: "archived" },
  ];

  const db = getDb();

  const productRows = await db
    .select({
      id: products.id,
      title: products.title,
      status: products.status,
      createdAt: products.created_at,
      variantCount: sql<number>`count(distinct ${variants.id})::int`,
      totalAvailableStock: sql<number>`coalesce(sum(${inventory.stock_available}), 0)::int`,
      minPriceCents: sql<number | null>`min(${variants.price_cents})::int`,
      primaryImageStoragePath: sql<string | null>`(
        select ${productImages.storage_path}
        from ${productImages}
        where ${productImages.product_id} = ${products.id}
        order by ${productImages.position} asc, ${productImages.created_at} asc
        limit 1
      )`,
    })
    .from(products)
    .leftJoin(variants, eq(variants.product_id, products.id))
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(currentFilter === "all" ? undefined : eq(products.status, currentFilter))
    .groupBy(products.id, products.title, products.status, products.created_at)
    .orderBy(desc(products.created_at));

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {t.productsList.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t.productsList.description}
          </p>
        </div>

        <div>
          <Link
            href="/admin/products/new"
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-brand-hover transition-colors cursor-pointer"
          >
            + {newProductT.actions.newProductButton}
          </Link>
        </div>
      </div>

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {filterTabs.map((tab) => {
          const isActive = currentFilter === tab.value;
          return (
            <Link
              key={tab.value}
              href={`/admin/products?status=${tab.value}`}
              className={`inline-flex min-h-[44px] items-center justify-center rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-brand text-white shadow-xs"
                  : "border border-line bg-surface text-ink hover:bg-line"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Productos: tarjetas en móvil (< md) y tabla en escritorio (>= md) */}
      {productRows.length === 0 ? (
        <div className="rounded-lg border border-line bg-white p-8 text-center text-sm text-muted shadow-xs">
          {format(newProductT.table.empty, { filter: currentFilter })}
        </div>
      ) : (
        <>
          {/* Vista móvil (< md): lista de tarjetas */}
          <div className="space-y-3 md:hidden">
            {productRows.map((product) => {
              const priceDisplay =
                product.minPriceCents !== null
                  ? format(newProductT.actions.fromPrice, {
                      price: formatAud(product.minPriceCents),
                    })
                  : newProductT.actions.noPrice;

              return (
                <div
                  key={product.id}
                  className="rounded-lg border border-line bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {product.primaryImageStoragePath ? (
                        <Image
                          src={publicImageUrl(product.primaryImageStoragePath)}
                          alt={product.title}
                          width={48}
                          height={48}
                          unoptimized
                          className="h-12 w-12 rounded-md object-cover border border-line shrink-0"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-md bg-surface border border-line text-base font-semibold text-muted shrink-0">
                          {product.title.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/admin/products/${product.id}`}
                          className="font-semibold text-ink hover:text-brand truncate block"
                        >
                          {product.title}
                        </Link>
                        <div className="text-xs text-muted font-medium mt-0.5 font-mono">
                          {priceDisplay}
                        </div>
                      </div>
                    </div>
                    <SimpleStatusBadge status={product.status} t={newProductT} />
                  </div>

                  <div className="flex items-center justify-between border-t border-line/60 pt-3 text-xs">
                    <div className="flex items-center gap-4 text-muted">
                      <span>
                        {newProductT.table.variants}:{" "}
                        <strong className="text-ink font-semibold">
                          {product.variantCount}
                        </strong>
                      </span>
                      <span>
                        {newProductT.table.availableStock}:{" "}
                        <strong className="text-ink font-semibold font-mono">
                          {product.totalAvailableStock}
                        </strong>
                      </span>
                    </div>
                    <Link
                      href={`/admin/products/${product.id}`}
                      className="inline-flex min-h-[44px] items-center text-xs font-semibold text-brand hover:underline"
                    >
                      {newProductT.actions.editLink}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Vista escritorio (>= md): tabla */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
            <table className="min-w-full divide-y divide-line text-left text-sm">
              <thead className="bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {newProductT.table.product}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {newProductT.table.status}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {newProductT.table.price}
                  </th>
                  <th scope="col" className="px-4 py-3 text-center">
                    {newProductT.table.variants}
                  </th>
                  <th scope="col" className="px-4 py-3 text-center">
                    {newProductT.table.availableStock}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {newProductT.table.action}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-white">
                {productRows.map((product) => {
                  const priceDisplay =
                    product.minPriceCents !== null
                      ? format(newProductT.actions.fromPrice, {
                          price: formatAud(product.minPriceCents),
                        })
                      : newProductT.actions.noPrice;

                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-surface/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {product.primaryImageStoragePath ? (
                            <Image
                              src={publicImageUrl(
                                product.primaryImageStoragePath,
                              )}
                              alt={product.title}
                              width={40}
                              height={40}
                              unoptimized
                              className="h-10 w-10 rounded-md object-cover border border-line shrink-0"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-surface border border-line text-sm font-semibold text-muted shrink-0">
                              {product.title.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <Link
                            href={`/admin/products/${product.id}`}
                            className="font-medium text-ink underline hover:text-brand"
                          >
                            {product.title}
                          </Link>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <SimpleStatusBadge status={product.status} t={newProductT} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-ink">
                        {priceDisplay}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center text-ink">
                        {Number(product.variantCount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center font-mono font-medium text-ink">
                        {Number(product.totalAvailableStock)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                        <Link
                          href={`/admin/products/${product.id}`}
                          className="font-medium text-brand hover:underline"
                        >
                          {newProductT.actions.editLink}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
