import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import {
  NewVariantForm,
  ProductStatusActions,
  UpdateProductForm,
  VariantRow,
  type VariantItemData,
} from "@/components/admin/ProductCatalogComponents";
import { ProductImages } from "@/components/admin/ProductImages";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { inventory, productImages, products, variants } from "@/lib/db/schema";

export const metadata = {
  title: "Detalle del Producto | Admin",
};

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

function renderStatusBadge(status: string) {
  switch (status) {
    case "active":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-300">
          Activo
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-800 border border-neutral-300">
          Borrador
        </span>
      );
    case "archived":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-300">
          Archivado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-800 border border-neutral-300">
          {status}
        </span>
      );
  }
}

export default async function AdminProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();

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

  return (
    <div className="space-y-8">
      {/* Encabezado y navegación */}
      <div className="flex flex-col gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <Link href="/admin" className="hover:underline">
              Admin
            </Link>
            <span>/</span>
            <Link href="/admin/products" className="hover:underline">
              Productos
            </Link>
            <span>/</span>
            <span className="font-mono text-neutral-700">{product.slug}</span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
              {product.title}
            </h1>
            {renderStatusBadge(product.status)}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Slug: <span className="font-mono">{product.slug}</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {product.status === "active" && (
            <Link
              href="/shop"
              target="_blank"
              className="inline-flex items-center rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 shadow-xs hover:bg-neutral-50"
            >
              Ver en tienda &rarr;
            </Link>
          )}
          <Link
            href="/admin/products"
            className="inline-flex items-center rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-neutral-800"
          >
            &larr; Volver a productos
          </Link>
        </div>
      </div>

      {/* Información básica */}
      <UpdateProductForm product={product} />

      {/* Estado del producto */}
      <ProductStatusActions productId={product.id} status={product.status} />

      {/* Fotos del producto */}
      <ProductImages productId={product.id} images={imageRows} />

      {/* Variantes e inventario */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-neutral-900">
              Variantes e inventario
            </h2>
            <p className="text-xs text-neutral-600">
              Cada variante posee su propio SKU, precio y registro de inventario.
            </p>
          </div>
        </div>

        {/* Tabla de variantes */}
        {variantRows.length === 0 ? (
          <div className="rounded-lg border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
            Este producto aún no tiene variantes registradas. Agregá al menos una variante para poder venderlo.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-600">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    SKU
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Título
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Precio AUD
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Comparación
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Físico
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Reservado
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Disponible
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {variantRows.map((v) => (
                  <VariantRow key={v.id} productId={product.id} variant={v} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Formulario para agregar variante */}
        <NewVariantForm productId={product.id} />
      </div>
    </div>
  );
}
