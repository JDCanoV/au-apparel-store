import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { CreateProductForm } from "@/components/admin/ProductCatalogComponents";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { inventory, products, variants } from "@/lib/db/schema";

export const metadata = {
  title: "Catálogo de Productos | Admin",
};

export const dynamic = "force-dynamic";

const statusParamSchema = z
  .enum(["all", "active", "draft", "archived"])
  .catch("all");

type StatusFilter = z.infer<typeof statusParamSchema>;

const FILTER_TABS: Array<{ label: string; value: StatusFilter }> = [
  { label: "Todos", value: "all" },
  { label: "Activos", value: "active" },
  { label: "Borradores", value: "draft" },
  { label: "Archivados", value: "archived" },
];

function renderStatusBadge(status: string) {
  switch (status) {
    case "active":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
          Activo
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-800 border border-neutral-300">
          Borrador
        </span>
      );
    case "archived":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
          Archivado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-800 border border-neutral-300">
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

  const resolvedParams = await searchParams;
  const rawStatus = typeof resolvedParams.status === "string" ? resolvedParams.status : undefined;
  const currentFilter = statusParamSchema.parse(rawStatus);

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
      <div className="flex flex-col gap-4 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <Link href="/admin" className="hover:underline">
              Admin
            </Link>
            <span>/</span>
            <span>Productos</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">
            Catálogo de Productos
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Administrá los productos, variantes y disponibilidad de stock en la tienda.
          </p>
        </div>
      </div>

      {/* Formulario de Nuevo Producto */}
      <CreateProductForm />

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        {FILTER_TABS.map((tab) => {
          const isActive = currentFilter === tab.value;
          return (
            <Link
              key={tab.value}
              href={`/admin/products?status=${tab.value}`}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-neutral-900 text-white"
                  : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Tabla de productos */}
      {productRows.length === 0 ? (
        <div className="rounded-lg border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          No se encontraron productos con el filtro seleccionado ({currentFilter}).
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
            <thead className="bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Título
                </th>
                <th scope="col" className="px-4 py-3">
                  Slug
                </th>
                <th scope="col" className="px-4 py-3">
                  Estado
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  Variantes
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  Stock disponible
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 bg-white">
              {productRows.map((product) => {
                return (
                  <tr key={product.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/products/${product.id}`}
                        className="font-medium text-neutral-900 underline hover:text-neutral-600"
                      >
                        {product.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-neutral-600">
                      {product.slug}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {renderStatusBadge(product.status)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-center text-neutral-700">
                      {Number(product.variantCount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-center font-mono font-medium text-neutral-900">
                      {Number(product.totalAvailableStock)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                      <Link
                        href={`/admin/products/${product.id}`}
                        className="font-medium text-neutral-900 underline hover:text-neutral-600"
                      >
                        Editar &rarr;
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
