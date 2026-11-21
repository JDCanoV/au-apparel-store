import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import {
  ProductAdvancedOptions,
  ProductDataAndCategoriesForm,
  ProductSizesSection,
  ProductVisibilityControl,
  type VariantItemData,
} from "@/components/admin/ProductCatalogComponents";
import { ProductColorsSection } from "@/components/admin/ProductColorsSection";
import { ProductImages } from "@/components/admin/ProductImages";
import { listCategories } from "@/lib/admin-categories";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import {
  inventory,
  productCategories,
  productImages,
  productOptions,
  products,
  variants,
} from "@/lib/db/schema";
import { adminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import { getLocale } from "@/lib/i18n/server";
import {
  COLOR_OPTION_NAME,
  getProductColorData,
  missingColorImages,
} from "@/lib/product-colors";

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
      colorValueId: productImages.color_value_id,
    })
    .from(productImages)
    .where(eq(productImages.product_id, product.id))
    .orderBy(productImages.position, productImages.created_at);

  const [colorOption] = await db
    .select({ id: productOptions.id })
    .from(productOptions)
    .where(
      and(
        eq(productOptions.product_id, product.id),
        eq(productOptions.name, COLOR_OPTION_NAME),
      ),
    )
    .limit(1);

  const hasColors = Boolean(colorOption);
  const colorData = hasColors
    ? await getProductColorData(db, product.id)
    : { colors: [], sizes: [], unassignedImageIds: [], imagesWithoutColor: [] };
  const missingColors = hasColors ? await missingColorImages(db, product.id) : [];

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
          <Link
            href="/admin/products"
            className="inline-flex items-center text-xs font-medium text-muted hover:text-ink hover:underline"
          >
            {t.productDetail.backToProducts}
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
            {product.title}
          </h1>
        </div>

        {product.status === "active" && (
          <div className="flex items-center">
            <Link
              href="/shop"
              target="_blank"
              className="inline-flex min-h-[44px] items-center rounded-md border border-brand bg-white px-3.5 py-2 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors"
            >
              {t.productDetail.viewInStore}
            </Link>
          </div>
        )}
      </div>

      {/* (a) Control de visibilidad */}
      <ProductVisibilityControl
        productId={product.id}
        status={product.status}
        missingColors={missingColors}
        t={t}
      />

      {/* (b) Fotos */}
      <ProductImages
        productId={product.id}
        images={imageRows}
        colors={
          hasColors
            ? colorData.colors.map((c) => ({
                id: c.id,
                name: c.name,
                hex: c.hex,
              }))
            : undefined
        }
        t={t}
      />

      {/* (c) Datos y categorías */}
      <ProductDataAndCategoriesForm
        product={product}
        categories={allCategories}
        assignedCategoryIds={assignedCategoryIds}
        locale={locale}
        t={t}
      />

      {/* (d) Colores o Tallas según corresponda */}
      {hasColors ? (
        <ProductColorsSection
          productId={product.id}
          colorData={colorData}
          images={imageRows}
          locale={locale}
          t={t}
        />
      ) : (
        <ProductSizesSection
          productId={product.id}
          variants={variantRows}
          locale={locale}
          t={t}
        />
      )}

      {/* (e) Opciones avanzadas */}
      <ProductAdvancedOptions
        productId={product.id}
        slug={product.slug}
        status={product.status}
        t={t}
      />
    </div>
  );
}
