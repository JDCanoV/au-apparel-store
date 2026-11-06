import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { CreateProductForm } from "@/components/admin/ProductCatalogComponents";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { inventory, products, variants } from "@/lib/db/schema";
import { format } from "@/lib/i18n/format";
import {
  adminCatalogMessages,
  type AdminCatalogMessages,
} from "@/lib/i18n/messages/admin-catalog";
import { getLocale } from "@/lib/i18n/server";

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

function renderStatusBadge(status: string, t: AdminCatalogMessages) {
  switch (status) {
    case "active":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
          {t.statusBadge.active}
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted border border-line">
          {t.statusBadge.draft}
        </span>
      );
    case "archived":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
          {t.statusBadge.archived}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted border border-line">
          {status}
        </span>
      );
  }
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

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
      slug: products.slug,
      status: products.status,
      createdAt: products.created_at,
      variantCount: sql<number>`count(distinct ${variants.id})::int`,
      totalAvailableStock: sql<number>`coalesce(sum(${inventory.stock_available}), 0)::int`,
    })
    .from(products)
    .leftJoin(variants, eq(variants.product_id, products.id))
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(currentFilter === "all" ? undefined : eq(products.status, currentFilter))
    .groupBy(products.id, products.title, products.slug, products.status, products.created_at)
    .orderBy(desc(products.created_at));

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <Link href="/admin" className="hover:underline hover:text-ink">
              {t.breadcrumbs.admin}
            </Link>
            <span>/</span>
            <span>{t.breadcrumbs.products}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            {t.productsList.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t.productsList.description}
          </p>
        </div>
      </div>

      {/* Formulario de Nuevo Producto */}
      <CreateProductForm t={t} />

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {filterTabs.map((tab) => {
          const isActive = currentFilter === tab.value;
          return (
            <Link
              key={tab.value}
              href={`/admin/products?status=${tab.value}`}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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

      {/* Tabla de productos */}
      {productRows.length === 0 ? (
        <div className="rounded-lg border border-line bg-white p-8 text-center text-sm text-muted shadow-xs">
          {format(t.productsList.table.empty, { filter: currentFilter })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
          <table className="min-w-full divide-y divide-line text-left text-sm">
            <thead className="bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">
                  {t.productsList.table.title}
                </th>
                <th scope="col" className="px-4 py-3">
                  {t.productsList.table.slug}
                </th>
                <th scope="col" className="px-4 py-3">
                  {t.productsList.table.status}
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  {t.productsList.table.variants}
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  {t.productsList.table.availableStock}
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  {t.productsList.table.action}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-white">
              {productRows.map((product) => {
                return (
                  <tr key={product.id} className="hover:bg-surface/40 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/products/${product.id}`}
                        className="font-medium text-ink underline hover:text-brand"
                      >
                        {product.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                      {product.slug}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {renderStatusBadge(product.status, t)}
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
                        {t.productsList.table.edit}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
