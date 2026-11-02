"use client";

import { useActionState, useState } from "react";

import {
  adjustStockAction,
  createProductAction,
  setProductStatusAction,
  updateProductAction,
  upsertVariantAction,
  type AdminCatalogActionState,
} from "@/actions/admin-catalog";
import { centsToPriceInput } from "@/lib/admin-catalog-form";
import { formatAud } from "@/lib/money";

// ---------------------------------------------------------------------------
// 1. Formulario para Crear Nuevo Producto
// ---------------------------------------------------------------------------
export function CreateProductForm() {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(createProductAction, null);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
      <h2 className="text-base font-semibold text-neutral-900">Nuevo producto</h2>
      <p className="mt-1 text-xs text-neutral-600">
        Ingresá el título del producto. Podés ingresar un slug personalizado o dejarlo en blanco para que se genere automáticamente.
      </p>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="title"
            className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
          >
            Título *
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            maxLength={120}
            placeholder="Ej: Remera Básica Negra"
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor="slug"
            className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
          >
            Slug (opcional)
          </label>
          <input
            id="slug"
            name="slug"
            type="text"
            maxLength={120}
            placeholder="Ej: remera-basica-negra"
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50"
        >
          {isPending ? "Creando producto..." : "Crear producto"}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Formulario para Editar Datos Básicos de Producto
// ---------------------------------------------------------------------------
interface UpdateProductFormProps {
  product: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
  };
}

export function UpdateProductForm({ product }: UpdateProductFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(updateProductAction, null);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
      <h2 className="text-base font-semibold text-neutral-900">
        Información del producto
      </h2>
      <p className="mt-1 text-xs text-neutral-600">
        Modificá los detalles generales del producto.
      </p>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          role="status"
        >
          Cambios guardados exitosamente.
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="productId" value={product.id} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-title"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Título *
            </label>
            <input
              id="edit-title"
              name="title"
              type="text"
              required
              maxLength={120}
              defaultValue={product.title}
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="edit-slug"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Slug *
            </label>
            <input
              id="edit-slug"
              name="slug"
              type="text"
              required
              maxLength={120}
              defaultValue={product.slug}
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-description"
            className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
          >
            Descripción
          </label>
          <textarea
            id="edit-description"
            name="description"
            rows={4}
            maxLength={2000}
            defaultValue={product.description ?? ""}
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50"
        >
          {isPending ? "Guardando cambios..." : "Guardar cambios"}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Botones para Cambiar Estado de Producto (Publicar / Pasar a borrador / Archivar)
// ---------------------------------------------------------------------------
interface ProductStatusActionsProps {
  productId: string;
  status: "draft" | "active" | "archived" | string;
}

export function ProductStatusActions({ productId, status }: ProductStatusActionsProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(setProductStatusAction, null);

  const handleArchiveSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const ok = window.confirm(
      "¿Seguro que deseas archivar este producto? El producto dejará de estar visible en la tienda.",
    );
    if (!ok) {
      e.preventDefault();
    }
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
      <h2 className="text-base font-semibold text-neutral-900">Estado del producto</h2>
      <p className="mt-1 text-xs text-neutral-600">
        Modificá la disponibilidad del producto. Los productos nunca se eliminan para preservar el historial.
      </p>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          role="status"
        >
          Estado actualizado correctamente.
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {status !== "active" && (
          <form action={formAction}>
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="status" value="active" />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-500 disabled:opacity-50"
            >
              {isPending ? "Actualizando..." : "Publicar"}
            </button>
          </form>
        )}

        {status !== "draft" && (
          <form action={formAction}>
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="status" value="draft" />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 shadow-xs transition-colors hover:bg-neutral-50 disabled:opacity-50"
            >
              {isPending ? "Actualizando..." : "Pasar a borrador"}
            </button>
          </form>
        )}

        {status !== "archived" && (
          <form action={formAction} onSubmit={handleArchiveSubmit}>
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="status" value="archived" />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-amber-500 disabled:opacity-50"
            >
              {isPending ? "Actualizando..." : "Archivar"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Formulario de Nueva Variante
// ---------------------------------------------------------------------------
interface NewVariantFormProps {
  productId: string;
}

export function NewVariantForm({ productId }: NewVariantFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(upsertVariantAction, null);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
      <h3 className="text-base font-semibold text-neutral-900">Nueva variante</h3>
      <p className="mt-1 text-xs text-neutral-600">
        Agregá una variante especificando su SKU único, título y precio en dólares AUD.
      </p>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          role="status"
        >
          Variante agregada exitosamente.
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="productId" value={productId} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="new-variant-sku"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              SKU *
            </label>
            <input
              id="new-variant-sku"
              name="sku"
              type="text"
              required
              maxLength={64}
              placeholder="Ej: TEST-M"
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-variant-title"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Título de variante *
            </label>
            <input
              id="new-variant-title"
              name="title"
              type="text"
              required
              maxLength={120}
              placeholder="Ej: Talle M / Negro"
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-variant-price"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Precio AUD *
            </label>
            <input
              id="new-variant-price"
              name="price"
              type="text"
              required
              placeholder="Ej: 29.90"
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-variant-compare"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Precio comparación (opcional)
            </label>
            <input
              id="new-variant-compare"
              name="compareAtPrice"
              type="text"
              placeholder="Ej: 39.90"
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50"
        >
          {isPending ? "Creando variante..." : "Crear variante"}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Fila y Formularios de Variante (Editar + Ajustar Stock)
// ---------------------------------------------------------------------------
export interface VariantItemData {
  id: string;
  sku: string;
  title: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  stockOnHand: number | null;
  stockReserved: number | null;
  stockAvailable: number | null;
  status: string;
}

interface VariantRowProps {
  productId: string;
  variant: VariantItemData;
}

export function VariantRow({ productId, variant }: VariantRowProps) {
  const [activePanel, setActivePanel] = useState<"none" | "edit" | "stock">("none");

  const [upsertState, upsertFormAction, upsertPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(upsertVariantAction, null);

  const [stockState, stockFormAction, stockPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(adjustStockAction, null);

  return (
    <>
      <tr className="hover:bg-neutral-50">
        <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-neutral-900">
          {variant.sku}
        </td>
        <td className="px-4 py-3 text-neutral-900">{variant.title}</td>
        <td className="whitespace-nowrap px-4 py-3 font-medium text-neutral-900">
          {formatAud(variant.priceCents)}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-neutral-600">
          {variant.compareAtPriceCents !== null
            ? formatAud(variant.compareAtPriceCents)
            : "—"}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-mono text-neutral-700">
          {variant.stockOnHand ?? 0}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-mono text-neutral-500">
          {variant.stockReserved ?? 0}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-neutral-900">
          {variant.stockAvailable ?? 0}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-right">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                setActivePanel(activePanel === "edit" ? "none" : "edit")
              }
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                activePanel === "edit"
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() =>
                setActivePanel(activePanel === "stock" ? "none" : "stock")
              }
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                activePanel === "stock"
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              Ajustar stock
            </button>
          </div>
        </td>
      </tr>

      {/* Panel para Editar Variante */}
      {activePanel === "edit" && (
        <tr className="bg-neutral-50">
          <td colSpan={8} className="px-4 py-4">
            <div className="rounded-lg border border-neutral-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-900">
                  Editar variante ({variant.sku})
                </h4>
                <button
                  type="button"
                  onClick={() => setActivePanel("none")}
                  className="text-xs text-neutral-500 hover:text-neutral-800"
                >
                  Cerrar &times;
                </button>
              </div>

              {upsertState?.error && (
                <div
                  className="mt-3 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
                  role="alert"
                >
                  {upsertState.error}
                </div>
              )}

              {upsertState?.success && (
                <div
                  className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700"
                  role="status"
                >
                  Variante actualizada correctamente.
                </div>
              )}

              <form action={upsertFormAction} className="mt-3 space-y-3">
                <input type="hidden" name="productId" value={productId} />
                <input type="hidden" name="variantId" value={variant.id} />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      SKU *
                    </label>
                    <input
                      name="sku"
                      type="text"
                      required
                      maxLength={64}
                      defaultValue={variant.sku}
                      disabled={upsertPending}
                      className="mt-1 block w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Título *
                    </label>
                    <input
                      name="title"
                      type="text"
                      required
                      maxLength={120}
                      defaultValue={variant.title}
                      disabled={upsertPending}
                      className="mt-1 block w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Precio AUD *
                    </label>
                    <input
                      name="price"
                      type="text"
                      required
                      defaultValue={centsToPriceInput(variant.priceCents)}
                      disabled={upsertPending}
                      className="mt-1 block w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Precio comparación (opcional)
                    </label>
                    <input
                      name="compareAtPrice"
                      type="text"
                      defaultValue={centsToPriceInput(variant.compareAtPriceCents)}
                      disabled={upsertPending}
                      className="mt-1 block w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActivePanel("none")}
                    className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={upsertPending}
                    className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {upsertPending ? "Guardando..." : "Guardar cambios"}
                  </button>
                </div>
              </form>
            </div>
          </td>
        </tr>
      )}

      {/* Panel para Ajustar Stock */}
      {activePanel === "stock" && (
        <tr className="bg-neutral-50">
          <td colSpan={8} className="px-4 py-4">
            <div className="rounded-lg border border-neutral-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-900">
                  Ajustar inventario ({variant.sku}) — Stock físico actual: {variant.stockOnHand ?? 0}
                </h4>
                <button
                  type="button"
                  onClick={() => setActivePanel("none")}
                  className="text-xs text-neutral-500 hover:text-neutral-800"
                >
                  Cerrar &times;
                </button>
              </div>

              {stockState?.error && (
                <div
                  className="mt-3 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
                  role="alert"
                >
                  {stockState.error}
                </div>
              )}

              {stockState?.success && (
                <div
                  className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700"
                  role="status"
                >
                  Stock ajustado exitosamente.
                </div>
              )}

              <form action={stockFormAction} className="mt-3 space-y-3">
                <input type="hidden" name="productId" value={productId} />
                <input type="hidden" name="variantId" value={variant.id} />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Ajuste de unidades *
                    </label>
                    <input
                      name="delta"
                      type="number"
                      step="1"
                      required
                      placeholder="Ej: 5 o -2"
                      disabled={stockPending}
                      className="mt-1 block w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
                    />
                    <span className="mt-0.5 block text-2xs text-neutral-500">
                      Positivo para sumar stock, negativo para restar.
                    </span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-neutral-700">
                      Nota / Motivo (opcional)
                    </label>
                    <input
                      name="note"
                      type="text"
                      maxLength={200}
                      placeholder="Ej: Ingreso de proveedor, corrección física"
                      disabled={stockPending}
                      className="mt-1 block w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActivePanel("none")}
                    className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={stockPending}
                    className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {stockPending ? "Ajustando..." : "Confirmar ajuste"}
                  </button>
                </div>
              </form>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
