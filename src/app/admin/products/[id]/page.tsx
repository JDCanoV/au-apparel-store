import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import {
  NewVariantForm,
  ProductStatusActions,
  ProductStatusBadge,
  UpdateProductForm,
  VariantCard,
  VariantRow,
  type VariantItemData,
} from "@/components/admin/ProductCatalogComponents";
import { ProductImages } from "@/components/admin/ProductImages";
import { ProductCategoriesForm } from "@/components/admin/CategoryComponents";
import { listCategories } from "@/lib/admin-categories";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { inventory, productCategories, productImages, products, variants } from "@/lib/db/schema";
import {
  adminCatalogMessages,
} from "@/lib/i18n/messages/admin-catalog";
import { adminCategoriesMessages } from "@/lib/i18n/messages/admin-categories";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];
  return {
    title: t.meta.productDetailTitle,
  };
}

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function AdminProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCatalogMessages[locale];

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const db = getDb();

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, parsedId.data))
    .limit(1);

  if (!product) {
    notFound();
  }

  const variantRows: VariantItemData[] = await db
    .select({
      id: variants.id,
      sku: variants.sku,
      title: variants.title,
      priceCents: variants.price_cents,
      compareAtPriceCents: variants.compare_at_price_cents,
      stockOnHand: inventory.stock_on_hand,
      stockReserved: inventory.stock_reserved,
      stockAvailable: inventory.stock_available,
      status: variants.status,
    })
    .from(variants)
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(eq(variants.product_id, product.id))
    .orderBy(variants.position, variants.created_at);

  const imageRows = await db
    .select({
      id: productImages.id,
      productId: productImages.product_id,
      storagePath: productImages.storage_path,
      altText: productImages.alt_text,
      position: productImages.position,
    })
    .from(productImages)
    .where(eq(productImages.product_id, product.id))
    .orderBy(productImages.position, productImages.created_at);

  const catMessages = adminCategoriesMessages[locale];
  const allCategories = await listCategories(db);
  const assignedRows = await db
    .select({ categoryId: productCategories.category_id })
    .from(productCategories)
    .where(eq(productCategories.product_id, product.id));
  const assignedCategoryIds = assignedRows.map((r) => r.categoryId);

  return (
    <div className="space-y-8">
      {/* Encabezado y navegación */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <Link href="/admin" className="hover:underline hover:text-ink">
              {t.breadcrumbs.admin}
            </Link>
            <span>/</span>
            <Link href="/admin/products" className="hover:underline hover:text-ink">
              {t.breadcrumbs.products}
            </Link>
            <span>/</span>
            <span className="font-mono text-ink">{product.slug}</span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {product.title}
            </h1>
            <ProductStatusBadge status={product.status} t={t} />
          </div>
          <p className="mt-1 text-xs text-muted">
            {t.productDetail.slugLabel} <span className="font-mono text-ink">{product.slug}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {product.status === "active" && (
            <Link
              href="/shop"
              target="_blank"
              className="inline-flex min-h-[44px] items-center rounded-md border border-brand bg-white px-3.5 py-2 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors"
            >
              {t.productDetail.viewInStore}
            </Link>
          )}
          <Link
            href="/admin/products"
            className="inline-flex min-h-[44px] items-center rounded-md bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-brand-hover transition-colors"
          >
            {t.productDetail.backToProducts}
          </Link>
        </div>
      </div>

      {/* Información básica */}
      <UpdateProductForm product={product} t={t} />

      {/* Estado del producto */}
      <ProductStatusActions productId={product.id} status={product.status} t={t} />

      {/* Categorías */}
      <ProductCategoriesForm
        productId={product.id}
        categories={allCategories}
        assignedCategoryIds={assignedCategoryIds}
        t={catMessages}
      />

      {/* Fotos del producto */}
      <ProductImages productId={product.id} images={imageRows} t={t} />

      {/* Variantes e inventario */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.productDetail.variantsSection.title}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {t.productDetail.variantsSection.description}
          </p>
        </div>

        {/* Variantes: tarjetas en móvil (< md) y tabla en escritorio (>= md) */}
        {variantRows.length === 0 ? (
          <div className="rounded-lg border border-line bg-white p-6 text-center text-sm text-muted shadow-xs">
            {t.productDetail.variantsSection.empty}
          </div>
        ) : (
          <>
            {/* Lista de tarjetas para móvil (< md) */}
            <div className="space-y-3 md:hidden">
              {variantRows.map((v) => (
                <VariantCard
                  key={v.id}
                  productId={product.id}
                  variant={v}
                  t={t}
                />
              ))}
            </div>

            {/* Tabla para pantallas medianas y grandes (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
              <table className="min-w-full divide-y divide-line text-left text-sm">
                <thead className="bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.sku}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.title}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.priceAud}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.compareAtPrice}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.physical}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.reserved}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.productDetail.variantsSection.table.available}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      {t.productDetail.variantsSection.table.actions}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {variantRows.map((v) => (
                    <VariantRow
                      key={v.id}
                      productId={product.id}
                      variant={v}
                      t={t}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Formulario para agregar variante */}
        <NewVariantForm productId={product.id} t={t} />
      </div>
    </div>
  );
}
