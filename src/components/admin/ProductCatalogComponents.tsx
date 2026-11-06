"use client";

import { useActionState, useState } from "react";
import Link from "next/link";

import {
  adjustStockAction,
  createProductAction,
  setProductStatusAction,
  updateProductAction,
  upsertVariantAction,
  type AdminCatalogActionState,
} from "@/actions/admin-catalog";
import { centsToPriceInput } from "@/lib/admin-catalog-form";
import { format } from "@/lib/i18n/format";
import type { AdminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import { formatAud } from "@/lib/money";

// ---------------------------------------------------------------------------
// 1. Formulario para Crear Nuevo Producto
// ---------------------------------------------------------------------------
interface CreateProductFormProps {
  t: AdminCatalogMessages;
}

export function CreateProductForm({ t }: CreateProductFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(createProductAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
        {t.createProductForm.title}
      </h2>
      <p className="mt-1 text-xs text-muted">
        {t.createProductForm.description}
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
            htmlFor="create-title"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.createProductForm.titleLabel}
          </label>
          <input
            id="create-title"
            name="title"
            type="text"
            required
            maxLength={120}
            placeholder={t.createProductForm.titlePlaceholder}
            disabled={isPending}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor="create-slug"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.createProductForm.slugLabel}
          </label>
          <input
            id="create-slug"
            name="slug"
            type="text"
            maxLength={120}
            placeholder={t.createProductForm.slugPlaceholder}
            disabled={isPending}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
        >
          {isPending
            ? t.createProductForm.submittingButton
            : t.createProductForm.submitButton}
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
  t: AdminCatalogMessages;
}

export function UpdateProductForm({ product, t }: UpdateProductFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(updateProductAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
        {t.updateProductForm.title}
      </h2>
      <p className="mt-1 text-xs text-muted">
        {t.updateProductForm.description}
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
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {t.updateProductForm.successMessage}
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="productId" value={product.id} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-title"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.updateProductForm.titleLabel}
            </label>
            <input
              id="edit-title"
              name="title"
              type="text"
              required
              maxLength={120}
              defaultValue={product.title}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="edit-slug"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.updateProductForm.slugLabel}
            </label>
            <input
              id="edit-slug"
              name="slug"
              type="text"
              required
              maxLength={120}
              defaultValue={product.slug}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-description"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.updateProductForm.descriptionLabel}
          </label>
          <textarea
            id="edit-description"
            name="description"
            rows={4}
            maxLength={2000}
            defaultValue={product.description ?? ""}
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
        >
          {isPending
            ? t.updateProductForm.submittingButton
            : t.updateProductForm.submitButton}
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
  t: AdminCatalogMessages;
}

export function ProductStatusActions({
  productId,
  status,
  t,
}: ProductStatusActionsProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(setProductStatusAction, null);

  const handleArchiveSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const ok = window.confirm(t.productStatusActions.archiveConfirm);
    if (!ok) {
      e.preventDefault();
    }
  };

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
        {t.productStatusActions.title}
      </h2>
      <p className="mt-1 text-xs text-muted">
        {t.productStatusActions.description}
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
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {t.productStatusActions.successMessage}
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-600 disabled:opacity-50"
            >
              {isPending
                ? t.productStatusActions.updating
                : t.productStatusActions.publish}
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2.5 text-sm font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 disabled:opacity-50"
            >
              {isPending
                ? t.productStatusActions.updating
                : t.productStatusActions.draft}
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-amber-600 disabled:opacity-50"
            >
              {isPending
                ? t.productStatusActions.updating
                : t.productStatusActions.archive}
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
  t: AdminCatalogMessages;
}

export function NewVariantForm({ productId, t }: NewVariantFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(upsertVariantAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
        {t.newVariantForm.title}
      </h3>
      <p className="mt-1 text-xs text-muted">
        {t.newVariantForm.description}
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
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {t.newVariantForm.successMessage}
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="productId" value={productId} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="new-variant-sku"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.newVariantForm.skuLabel}
            </label>
            <input
              id="new-variant-sku"
              name="sku"
              type="text"
              required
              maxLength={64}
              placeholder={t.newVariantForm.skuPlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-variant-title"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.newVariantForm.titleLabel}
            </label>
            <input
              id="new-variant-title"
              name="title"
              type="text"
              required
              maxLength={120}
              placeholder={t.newVariantForm.titlePlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-variant-price"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.newVariantForm.priceLabel}
            </label>
            <input
              id="new-variant-price"
              name="price"
              type="text"
              required
              placeholder={t.newVariantForm.pricePlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-variant-compare"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.newVariantForm.compareAtPriceLabel}
            </label>
            <input
              id="new-variant-compare"
              name="compareAtPrice"
              type="text"
              placeholder={t.newVariantForm.compareAtPricePlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
        >
          {isPending
            ? t.newVariantForm.submittingButton
            : t.newVariantForm.submitButton}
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

export interface EditVariantPanelProps {
  productId: string;
  variant: VariantItemData;
  t: AdminCatalogMessages;
  onClose: () => void;
  idPrefix?: string;
}

export function EditVariantPanel({
  productId,
  variant,
  t,
  onClose,
  idPrefix = `edit-var-${variant.id}`,
}: EditVariantPanelProps) {
  const [upsertState, upsertFormAction, upsertPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(upsertVariantAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-4 sm:p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {format(t.editVariantPanel.title, { sku: variant.sku })}
        </h4>
        <button
          type="button"
          aria-label={t.editVariantPanel.close}
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink"
        >
          {t.editVariantPanel.close}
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
          className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800"
          role="status"
        >
          {t.editVariantPanel.successMessage}
        </div>
      )}

      <form action={upsertFormAction} className="mt-3 space-y-3">
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="variantId" value={variant.id} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor={`${idPrefix}-sku`}
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.editVariantPanel.skuLabel}
            </label>
            <input
              id={`${idPrefix}-sku`}
              name="sku"
              type="text"
              required
              maxLength={64}
              defaultValue={variant.sku}
              disabled={upsertPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-title`}
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.editVariantPanel.titleLabel}
            </label>
            <input
              id={`${idPrefix}-title`}
              name="title"
              type="text"
              required
              maxLength={120}
              defaultValue={variant.title}
              disabled={upsertPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-price`}
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.editVariantPanel.priceLabel}
            </label>
            <input
              id={`${idPrefix}-price`}
              name="price"
              type="text"
              required
              defaultValue={centsToPriceInput(variant.priceCents)}
              disabled={upsertPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-compare`}
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.editVariantPanel.compareAtPriceLabel}
            </label>
            <input
              id={`${idPrefix}-compare`}
              name="compareAtPrice"
              type="text"
              defaultValue={centsToPriceInput(variant.compareAtPriceCents)}
              disabled={upsertPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface"
          >
            {t.editVariantPanel.cancel}
          </button>
          <button
            type="submit"
            disabled={upsertPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
          >
            {upsertPending
              ? t.editVariantPanel.submittingButton
              : t.editVariantPanel.submitButton}
          </button>
        </div>
      </form>
    </div>
  );
}

export interface AdjustStockPanelProps {
  productId: string;
  variant: VariantItemData;
  t: AdminCatalogMessages;
  onClose: () => void;
  idPrefix?: string;
}

export function AdjustStockPanel({
  productId,
  variant,
  t,
  onClose,
  idPrefix = `stock-${variant.id}`,
}: AdjustStockPanelProps) {
  const [stockState, stockFormAction, stockPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(adjustStockAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-4 sm:p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {format(t.adjustStockPanel.title, {
            sku: variant.sku,
            stockOnHand: variant.stockOnHand ?? 0,
          })}
        </h4>
        <button
          type="button"
          aria-label={t.adjustStockPanel.close}
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink"
        >
          {t.adjustStockPanel.close}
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
          className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800"
          role="status"
        >
          {t.adjustStockPanel.successMessage}
        </div>
      )}

      <form action={stockFormAction} className="mt-3 space-y-3">
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="variantId" value={variant.id} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-delta`}
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.adjustStockPanel.deltaLabel}
            </label>
            <input
              id={`${idPrefix}-delta`}
              name="delta"
              type="number"
              step="1"
              required
              placeholder={t.adjustStockPanel.deltaPlaceholder}
              disabled={stockPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
            <span className="mt-1 block text-2xs text-muted">
              {t.adjustStockPanel.deltaHelp}
            </span>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-note`}
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.adjustStockPanel.noteLabel}
            </label>
            <input
              id={`${idPrefix}-note`}
              name="note"
              type="text"
              maxLength={200}
              placeholder={t.adjustStockPanel.notePlaceholder}
              disabled={stockPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface"
          >
            {t.adjustStockPanel.cancel}
          </button>
          <button
            type="submit"
            disabled={stockPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
          >
            {stockPending
              ? t.adjustStockPanel.submittingButton
              : t.adjustStockPanel.submitButton}
          </button>
        </div>
      </form>
    </div>
  );
}

interface VariantRowProps {
  productId: string;
  variant: VariantItemData;
  t: AdminCatalogMessages;
}

export function VariantRow({ productId, variant, t }: VariantRowProps) {
  const [activePanel, setActivePanel] = useState<"none" | "edit" | "stock">("none");

  return (
    <>
      <tr className="hover:bg-surface/50">
        <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-ink">
          {variant.sku}
        </td>
        <td className="px-4 py-3 text-ink">{variant.title}</td>
        <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
          {formatAud(variant.priceCents)}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-muted">
          {variant.compareAtPriceCents !== null
            ? formatAud(variant.compareAtPriceCents)
            : "—"}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-mono text-muted">
          {variant.stockOnHand ?? 0}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-mono text-muted">
          {variant.stockReserved ?? 0}
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-ink">
          {variant.stockAvailable ?? 0}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-right">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                setActivePanel(activePanel === "edit" ? "none" : "edit")
              }
              className={`inline-flex min-h-[38px] items-center justify-center rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activePanel === "edit"
                  ? "bg-brand text-white"
                  : "border border-brand text-brand hover:bg-brand/5"
              }`}
            >
              {t.productDetail.variantsSection.actions.edit}
            </button>
            <button
              type="button"
              onClick={() =>
                setActivePanel(activePanel === "stock" ? "none" : "stock")
              }
              className={`inline-flex min-h-[38px] items-center justify-center rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activePanel === "stock"
                  ? "bg-brand text-white"
                  : "border border-brand text-brand hover:bg-brand/5"
              }`}
            >
              {t.productDetail.variantsSection.actions.adjustStock}
            </button>
          </div>
        </td>
      </tr>

      {/* Panel para Editar Variante */}
      {activePanel === "edit" && (
        <tr className="bg-surface/30">
          <td colSpan={8} className="px-4 py-4">
            <EditVariantPanel
              productId={productId}
              variant={variant}
              t={t}
              onClose={() => setActivePanel("none")}
              idPrefix={`edit-var-${variant.id}`}
            />
          </td>
        </tr>
      )}

      {/* Panel para Ajustar Stock */}
      {activePanel === "stock" && (
        <tr className="bg-surface/30">
          <td colSpan={8} className="px-4 py-4">
            <AdjustStockPanel
              productId={productId}
              variant={variant}
              t={t}
              onClose={() => setActivePanel("none")}
              idPrefix={`stock-${variant.id}`}
            />
          </td>
        </tr>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 6. Tarjeta de Variante para Móvil (< md)
// ---------------------------------------------------------------------------
export interface VariantCardProps {
  productId: string;
  variant: VariantItemData;
  t: AdminCatalogMessages;
}

export function VariantCard({ productId, variant, t }: VariantCardProps) {
  const [activePanel, setActivePanel] = useState<"none" | "edit" | "stock">("none");

  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-xs">
      {/* Arriba: SKU (mono) + título */}
      <div>
        <span className="block font-mono text-xs font-semibold uppercase tracking-wider text-muted">
          {variant.sku}
        </span>
        <h4 className="mt-0.5 text-sm font-semibold text-ink break-words">
          {variant.title}
        </h4>
      </div>

      {/* Precio AUD y comparación tachada */}
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-sm font-bold text-ink">
          {formatAud(variant.priceCents)}
        </span>
        {variant.compareAtPriceCents !== null && (
          <span className="text-xs text-muted line-through">
            {formatAud(variant.compareAtPriceCents)}
          </span>
        )}
      </div>

      {/* Fila con tres datos chicos: Físico / Reservado / Disponible */}
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-md bg-surface p-2.5 text-center">
        <div>
          <span className="block text-2xs uppercase tracking-wider text-muted">
            {t.productDetail.variantsSection.table.physical}
          </span>
          <span className="mt-0.5 block font-mono text-xs text-muted">
            {variant.stockOnHand ?? 0}
          </span>
        </div>
        <div>
          <span className="block text-2xs uppercase tracking-wider text-muted">
            {t.productDetail.variantsSection.table.reserved}
          </span>
          <span className="mt-0.5 block font-mono text-xs text-muted">
            {variant.stockReserved ?? 0}
          </span>
        </div>
        <div>
          <span className="block text-2xs uppercase tracking-wider text-muted">
            {t.productDetail.variantsSection.table.available}
          </span>
          <span className="mt-0.5 block font-mono text-xs font-bold text-ink">
            {variant.stockAvailable ?? 0}
          </span>
        </div>
      </div>

      {/* Abajo: botones Editar y Ajustar stock a ancho completo (2 columnas), >= 44px */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            setActivePanel(activePanel === "edit" ? "none" : "edit")
          }
          className={`inline-flex min-h-[44px] items-center justify-center rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
            activePanel === "edit"
              ? "bg-brand text-white"
              : "border border-brand text-brand hover:bg-brand/5"
          }`}
        >
          {t.productDetail.variantsSection.actions.edit}
        </button>
        <button
          type="button"
          onClick={() =>
            setActivePanel(activePanel === "stock" ? "none" : "stock")
          }
          className={`inline-flex min-h-[44px] items-center justify-center rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
            activePanel === "stock"
              ? "bg-brand text-white"
              : "border border-brand text-brand hover:bg-brand/5"
          }`}
        >
          {t.productDetail.variantsSection.actions.adjustStock}
        </button>
      </div>

      {/* Formularios desplegados dentro de la misma tarjeta */}
      {activePanel === "edit" && (
        <div className="mt-4 border-t border-line pt-4">
          <EditVariantPanel
            productId={productId}
            variant={variant}
            t={t}
            onClose={() => setActivePanel("none")}
            idPrefix={`card-edit-${variant.id}`}
          />
        </div>
      )}

      {activePanel === "stock" && (
        <div className="mt-4 border-t border-line pt-4">
          <AdjustStockPanel
            productId={productId}
            variant={variant}
            t={t}
            onClose={() => setActivePanel("none")}
            idPrefix={`card-stock-${variant.id}`}
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Badge de Estado de Producto
// ---------------------------------------------------------------------------
export function ProductStatusBadge({
  status,
  t,
}: {
  status: string;
  t: AdminCatalogMessages;
}) {
  switch (status) {
    case "active":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-300">
          {t.statusBadge.active}
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted border border-line">
          {t.statusBadge.draft}
        </span>
      );
    case "archived":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-300">
          {t.statusBadge.archived}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted border border-line">
          {status}
        </span>
      );
  }
}

// ---------------------------------------------------------------------------
// 8. Tarjeta de Producto para Móvil (< md) en /admin/products
// ---------------------------------------------------------------------------
export interface AdminProductCardData {
  id: string;
  title: string;
  slug: string;
  status: string;
  variantCount: number;
  totalAvailableStock: number;
}

export interface AdminProductCardProps {
  product: AdminProductCardData;
  t: AdminCatalogMessages;
}

export function AdminProductCard({ product, t }: AdminProductCardProps) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/admin/products/${product.id}`}
            className="text-sm font-semibold text-ink hover:text-brand hover:underline break-words"
          >
            {product.title}
          </Link>
          <p className="mt-0.5 font-mono text-xs text-muted break-all">
            {product.slug}
          </p>
        </div>
        <div className="shrink-0">
          <ProductStatusBadge status={product.status} t={t} />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-md bg-surface p-2.5 text-center">
        <div>
          <span className="block text-2xs uppercase tracking-wider text-muted">
            {t.productsList.table.variants}
          </span>
          <span className="mt-0.5 block font-mono text-xs font-medium text-ink">
            {Number(product.variantCount)}
          </span>
        </div>
        <div>
          <span className="block text-2xs uppercase tracking-wider text-muted">
            {t.productsList.table.availableStock}
          </span>
          <span className="mt-0.5 block font-mono text-xs font-semibold text-ink">
            {Number(product.totalAvailableStock)}
          </span>
        </div>
      </div>

      <div className="mt-3">
        <Link
          href={`/admin/products/${product.id}`}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors"
        >
          {t.productsList.table.edit}
        </Link>
      </div>
    </div>
  );
}
