"use client";

import { useActionState, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  adjustStockAction,
  setProductStatusAction,
  updateProductAction,
  updateProductAndCategoriesAction,
  updateProductSlugAction,
  upsertVariantAction,
  type AdminCatalogActionState,
} from "@/actions/admin-catalog";
import { convertToColorsAction } from "@/actions/admin-product-colors";
import { ColorSwatchPicker } from "@/components/admin/ColorSwatchPicker";
import { categoryDisplayName } from "@/lib/admin-categories";
import { centsToPriceInput } from "@/lib/admin-catalog-form";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { AdminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import { formatAud } from "@/lib/money";

// ---------------------------------------------------------------------------
// 1. Control de Visibilidad del Producto (Visible en tienda / Oculto)
// ---------------------------------------------------------------------------
export interface ProductVisibilityControlProps {
  productId: string;
  status: "draft" | "active" | "archived" | string;
  t: AdminCatalogMessages;
  missingColors?: string[];
}

export function ProductVisibilityControl({
  productId,
  status,
  t,
  missingColors = [],
}: ProductVisibilityControlProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(setProductStatusAction, null);

  const isActive = status === "active";
  const isDraft = status === "draft";
  const isArchived = status === "archived";

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                isActive
                  ? "bg-emerald-600"
                  : isArchived
                  ? "bg-amber-600"
                  : "bg-muted"
              }`}
              aria-hidden="true"
            />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {isActive
                ? t.visibility.activeLabel
                : isArchived
                ? t.visibility.archivedLabel
                : t.visibility.draftLabel}
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            {isActive
              ? t.visibility.activeDesc
              : isArchived
              ? t.visibility.archivedDesc
              : t.visibility.draftDesc}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isActive ? (
            <form action={formAction}>
              <input type="hidden" name="productId" value={productId} />
              <input type="hidden" name="status" value="draft" />
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 disabled:opacity-50"
              >
                {isPending ? t.visibility.updating : t.visibility.hide}
              </button>
            </form>
          ) : isDraft ? (
            <form action={formAction}>
              <input type="hidden" name="productId" value={productId} />
              <input type="hidden" name="status" value="active" />
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
              >
                {isPending ? t.visibility.updating : t.visibility.makeVisible}
              </button>
            </form>
          ) : (
            <form action={formAction}>
              <input type="hidden" name="productId" value={productId} />
              <input type="hidden" name="status" value="draft" />
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 disabled:opacity-50"
              >
                {isPending ? t.visibility.updating : t.visibility.restore}
              </button>
            </form>
          )}
        </div>
      </div>

      {missingColors && missingColors.length > 0 && (
        <div
          className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
          role="alert"
        >
          <span className="font-semibold block mb-0.5">
            ⚠️ {format(t.visibility.missingColorsNotice, {
              colors: missingColors.join(", "),
            })}
          </span>
          <span className="text-amber-700">
            {t.colorsSection.missingPhotosNotice}
          </span>
        </div>
      )}

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
          role="status"
        >
          {t.visibility.statusSuccess}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Formulario Unificado: Datos y Categorías (Un solo botón Guardar)
// ---------------------------------------------------------------------------
export interface CategoryOption {
  id: string;
  name: string;
  name_es?: string | null;
}

export interface ProductDataAndCategoriesFormProps {
  product: {
    id: string;
    title: string;
    description: string | null;
  };
  categories: CategoryOption[];
  assignedCategoryIds: string[];
  locale: Locale;
  t: AdminCatalogMessages;
}

export function ProductDataAndCategoriesForm({
  product,
  categories,
  assignedCategoryIds,
  locale,
  t,
}: ProductDataAndCategoriesFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(updateProductAndCategoriesAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {t.dataAndCategories.title}
        </h2>
        <p className="mt-1 text-xs text-muted">
          {t.dataAndCategories.description}
        </p>
      </div>

      {state?.error && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {t.dataAndCategories.successMessage}
        </div>
      )}

      <form action={formAction} className="space-y-5">
        <input type="hidden" name="productId" value={product.id} />

        <div>
          <label
            htmlFor="data-title"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.dataAndCategories.titleLabel}
          </label>
          <input
            id="data-title"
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
            htmlFor="data-description"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.dataAndCategories.descriptionLabel}
          </label>
          <textarea
            id="data-description"
            name="description"
            rows={3}
            maxLength={2000}
            placeholder={t.dataAndCategories.descriptionPlaceholder}
            defaultValue={product.description ?? ""}
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-muted mb-2">
            {t.dataAndCategories.categoriesLabel}
          </label>
          {categories.length === 0 ? (
            <p className="text-xs text-muted italic">
              {t.dataAndCategories.noCategories}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => {
                const isChecked = assignedCategoryIds.includes(cat.id);
                return (
                  <label
                    key={cat.id}
                    className="flex min-h-[44px] items-center gap-3 rounded-md border border-line bg-surface/30 px-3 py-2 text-xs font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      name="categoryIds"
                      value={cat.id}
                      defaultChecked={isChecked}
                      disabled={isPending}
                      className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
                    />
                    <span className="truncate">
                      {categoryDisplayName(
                        { name: cat.name, name_es: cat.name_es ?? null },
                        locale,
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
          >
            {isPending
              ? t.dataAndCategories.submittingButton
              : t.dataAndCategories.submitButton}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Tallas, Precio y Stock (Tabla en Escritorio, Tarjetas en Móvil)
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
          {format(t.editVariantPanel.title, { title: variant.title })}
        </h4>
        <button
          type="button"
          aria-label={t.editVariantPanel.close}
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink cursor-pointer"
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
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-surface/40 px-3 py-2 font-mono text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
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
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface cursor-pointer"
          >
            {t.editVariantPanel.cancel}
          </button>
          <button
            type="submit"
            disabled={upsertPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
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
          {format(t.adjustStockPanel.title, { title: variant.title })}
        </h4>
        <button
          type="button"
          aria-label={t.adjustStockPanel.close}
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink cursor-pointer"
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

      <form action={stockFormAction} className="mt-3 space-y-4">
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="variantId" value={variant.id} />

        <div>
          <label
            htmlFor={`${idPrefix}-targetStock`}
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.adjustStockPanel.currentStockLabel}
          </label>
          <input
            id={`${idPrefix}-targetStock`}
            name="targetStock"
            type="number"
            min="0"
            step="1"
            required
            defaultValue={variant.stockOnHand ?? 0}
            disabled={stockPending}
            className="mt-1 block min-h-[44px] w-full max-w-xs rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
          <span className="mt-1 block text-2xs text-muted">
            {t.adjustStockPanel.currentStockHelp}
          </span>
        </div>

        <details className="group text-xs">
          <summary className="cursor-pointer font-medium text-muted hover:text-ink">
            {t.adjustStockPanel.noteToggle}
          </summary>
          <div className="mt-2 max-w-md">
            <input
              id={`${idPrefix}-note`}
              name="note"
              type="text"
              maxLength={200}
              placeholder={t.adjustStockPanel.notePlaceholder}
              disabled={stockPending}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </details>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface cursor-pointer"
          >
            {t.adjustStockPanel.cancel}
          </button>
          <button
            type="submit"
            disabled={stockPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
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

export interface VariantRowProps {
  productId: string;
  variant: VariantItemData;
  t: AdminCatalogMessages;
}

export function VariantRow({ productId, variant, t }: VariantRowProps) {
  const [activePanel, setActivePanel] = useState<"none" | "edit" | "stock">("none");
  const isOutOfStock = (variant.stockAvailable ?? 0) <= 0;
  const hasReserved = (variant.stockReserved ?? 0) > 0;

  return (
    <>
      <tr className="hover:bg-surface/50">
        <td className="px-4 py-3 text-ink font-medium">{variant.title}</td>
        <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
          {formatAud(variant.priceCents)}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-muted">
          {variant.compareAtPriceCents !== null
            ? formatAud(variant.compareAtPriceCents)
            : "—"}
        </td>
        <td className="whitespace-nowrap px-4 py-3">
          {isOutOfStock ? (
            <span className="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 border border-red-200">
              {t.sizesSection.outOfStock}
            </span>
          ) : (
            <span className="font-mono font-semibold text-ink">
              {variant.stockAvailable}
            </span>
          )}
          {hasReserved && (
            <span className="block text-[11px] text-muted font-normal mt-0.5">
              {format(t.sizesSection.reservedNote, {
                count: variant.stockReserved ?? 0,
              })}
            </span>
          )}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-right">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                setActivePanel(activePanel === "edit" ? "none" : "edit")
              }
              className={`inline-flex min-h-[38px] items-center justify-center rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activePanel === "edit"
                  ? "bg-brand text-white"
                  : "border border-brand text-brand hover:bg-brand/5"
              }`}
            >
              {t.sizesSection.actions.edit}
            </button>
            <button
              type="button"
              onClick={() =>
                setActivePanel(activePanel === "stock" ? "none" : "stock")
              }
              className={`inline-flex min-h-[38px] items-center justify-center rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activePanel === "stock"
                  ? "bg-brand text-white"
                  : "border border-brand text-brand hover:bg-brand/5"
              }`}
            >
              {t.sizesSection.actions.adjustStock}
            </button>
          </div>
        </td>
      </tr>

      {/* Panel para Editar Variante */}
      {activePanel === "edit" && (
        <tr className="bg-surface/30">
          <td colSpan={5} className="px-4 py-4">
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
          <td colSpan={5} className="px-4 py-4">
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

export interface VariantCardProps {
  productId: string;
  variant: VariantItemData;
  t: AdminCatalogMessages;
}

export function VariantCard({ productId, variant, t }: VariantCardProps) {
  const [activePanel, setActivePanel] = useState<"none" | "edit" | "stock">("none");
  const isOutOfStock = (variant.stockAvailable ?? 0) <= 0;
  const hasReserved = (variant.stockReserved ?? 0) > 0;

  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-ink break-words">
            {variant.title}
          </h4>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-sm font-bold text-ink">
              {formatAud(variant.priceCents)}
            </span>
            {variant.compareAtPriceCents !== null && (
              <span className="text-xs text-muted line-through">
                {formatAud(variant.compareAtPriceCents)}
              </span>
            )}
          </div>
        </div>

        <div>
          {isOutOfStock ? (
            <span className="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 border border-red-200">
              {t.sizesSection.outOfStock}
            </span>
          ) : (
            <span className="font-mono text-xs font-semibold text-ink">
              {variant.stockAvailable} {t.sizesSection.table.available.toLowerCase()}
            </span>
          )}
          {hasReserved && (
            <span className="block text-[11px] text-muted text-right mt-0.5">
              {format(t.sizesSection.reservedNote, {
                count: variant.stockReserved ?? 0,
              })}
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            setActivePanel(activePanel === "edit" ? "none" : "edit")
          }
          className={`inline-flex min-h-[44px] items-center justify-center rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activePanel === "edit"
              ? "bg-brand text-white"
              : "border border-brand text-brand hover:bg-brand/5"
          }`}
        >
          {t.sizesSection.actions.edit}
        </button>
        <button
          type="button"
          onClick={() =>
            setActivePanel(activePanel === "stock" ? "none" : "stock")
          }
          className={`inline-flex min-h-[44px] items-center justify-center rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activePanel === "stock"
              ? "bg-brand text-white"
              : "border border-brand text-brand hover:bg-brand/5"
          }`}
        >
          {t.sizesSection.actions.adjustStock}
        </button>
      </div>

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
// 4. Formulario de Nueva Talla (SKU autogenerado + Stock inicial)
// ---------------------------------------------------------------------------
export interface NewVariantFormProps {
  productId: string;
  variants?: VariantItemData[];
  t: AdminCatalogMessages;
}

export function NewVariantForm({
  productId,
  variants = [],
  t,
}: NewVariantFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(upsertVariantAction, null);

  const lastVariant = variants[variants.length - 1];
  const defaultPrice = lastVariant ? centsToPriceInput(lastVariant.priceCents) : "";
  const defaultCompare = lastVariant?.compareAtPriceCents
    ? centsToPriceInput(lastVariant.compareAtPriceCents)
    : "";

  return (
    <div className="rounded-lg border border-line bg-surface/30 p-6 shadow-xs">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
        {t.sizesSection.newSizeTitle}
      </h3>
      <p className="mt-1 text-xs text-muted">
        {t.sizesSection.newSizeDescription}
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
          {t.sizesSection.successMessage}
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="productId" value={productId} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="new-size-title"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.sizesSection.sizeLabel}
            </label>
            <input
              id="new-size-title"
              name="title"
              type="text"
              required
              maxLength={120}
              placeholder={t.sizesSection.sizePlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-size-price"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.sizesSection.priceLabel}
            </label>
            <input
              id="new-size-price"
              name="price"
              type="text"
              required
              defaultValue={defaultPrice}
              placeholder="e.g. 29.90"
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-size-compare"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.sizesSection.compareAtPriceLabel}
            </label>
            <input
              id="new-size-compare"
              name="compareAtPrice"
              type="text"
              defaultValue={defaultCompare}
              placeholder="e.g. 39.90"
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-size-initial-stock"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.sizesSection.initialStockLabel}
            </label>
            <input
              id="new-size-initial-stock"
              name="initialStock"
              type="number"
              min="0"
              step="1"
              defaultValue="0"
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
        >
          {isPending
            ? t.sizesSection.submittingButton
            : t.sizesSection.submitButton}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4b. Panel para Convertir Producto a Colores (existingVariantsColor)
// ---------------------------------------------------------------------------
export interface ConvertToColorsPanelProps {
  productId: string;
  variants: VariantItemData[];
  locale: Locale;
  t: AdminCatalogMessages;
  onClose: () => void;
}

export function ConvertToColorsPanel({
  productId,
  variants,
  locale,
  t,
  onClose,
}: ConvertToColorsPanelProps) {
  const router = useRouter();
  const [existingName, setExistingName] = useState("");
  const [existingHex, setExistingHex] = useState("#000000");

  const [hasSecondColor, setHasSecondColor] = useState(false);
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#FFFFFF");
  const firstVariant = variants[0];
  const [newColorPrice, setNewColorPrice] = useState(
    firstVariant ? centsToPriceInput(firstVariant.priceCents) : "",
  );
  const [newColorCompareAtPrice, setNewColorCompareAtPrice] = useState(
    firstVariant?.compareAtPriceCents
      ? centsToPriceInput(firstVariant.compareAtPriceCents)
      : "",
  );
  const [newColorStock, setNewColorStock] = useState<Record<string, number>>({});
  const [newColorFiles, setNewColorFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const added = Array.from(e.target.files);
    const urls = added.map((f) => URL.createObjectURL(f));
    setNewColorFiles((prev) => [...prev, ...added]);
    setPreviewUrls((prev) => [...prev, ...urls]);
    e.target.value = "";
  };

  const handleRemoveFile = (index: number) => {
    setNewColorFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviewUrls((prev) => {
      const u = prev[index];
      if (u) URL.revokeObjectURL(u);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const formData = new FormData();
    formData.append("productId", productId);
    formData.append("existingColorName", existingName);
    formData.append("existingColorHex", existingHex);

    if (hasSecondColor && newColorName.trim()) {
      formData.append("newColorName", newColorName);
      formData.append("newColorHex", newColorHex);
      formData.append("newColorPrice", newColorPrice);
      if (newColorCompareAtPrice) {
        formData.append("newColorCompareAtPrice", newColorCompareAtPrice);
      }
      formData.append("newColorStockBySize", JSON.stringify(newColorStock));
      newColorFiles.forEach((f) => formData.append("photos", f));
    }

    startTransition(async () => {
      const res = await convertToColorsAction(formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setNotice(t.colorsSection.convertNotice);
        router.refresh();
        onClose();
      }
    });
  };

  return (
    <div className="rounded-lg border border-line bg-surface/30 p-5 sm:p-6 shadow-xs space-y-5">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.colorsSection.convertTitle}
          </h3>
          <p className="mt-1 text-xs text-muted">
            {t.colorsSection.convertHelp}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink cursor-pointer"
        >
          {t.colorsSection.close}
        </button>
      </div>

      {error && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          role="alert"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Color de las variantes existentes */}
        <div className="space-y-4 rounded-md border border-line bg-white p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.colorsSection.existingColorName}
          </h4>
          <p className="text-xs text-muted">
            {t.colorsSection.convertHelp}
          </p>

          <div className="max-w-sm">
            <label
              htmlFor="convert-existing-name"
              className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
            >
              {t.colorsSection.nameLabel}
            </label>
            <input
              id="convert-existing-name"
              type="text"
              required
              placeholder={t.colorsSection.existingColorPlaceholder}
              value={existingName}
              onChange={(e) => setExistingName(e.target.value)}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              {t.colorsSection.existingColorSwatch}
            </span>
            <ColorSwatchPicker
              id="convert-existing-swatch"
              value={existingHex}
              onChange={setExistingHex}
              locale={locale}
            />
          </div>
        </div>

        {/* Segundo color opcional */}
        <div className="space-y-4 rounded-md border border-line bg-white p-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={hasSecondColor}
              onChange={(e) => setHasSecondColor(e.target.checked)}
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
            />
            <span className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.colorsSection.hasSecondColorPrompt}
            </span>
          </label>

          {hasSecondColor && (
            <div className="space-y-4 pt-3 border-t border-line">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="convert-new-name"
                    className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
                  >
                    {t.colorsSection.newColorName}
                  </label>
                  <input
                    id="convert-new-name"
                    type="text"
                    required={hasSecondColor}
                    placeholder={t.colorsSection.newColorNamePlaceholder}
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>

                <div>
                  <label
                    htmlFor="convert-new-price"
                    className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
                  >
                    {t.colorsSection.priceLabel}
                  </label>
                  <input
                    id="convert-new-price"
                    type="text"
                    required={hasSecondColor}
                    placeholder={t.colorsSection.pricePlaceholder}
                    value={newColorPrice}
                    onChange={(e) => setNewColorPrice(e.target.value)}
                    className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink font-mono shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>

                <div>
                  <label
                    htmlFor="convert-new-compare"
                    className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
                  >
                    {t.colorsSection.compareAtPriceLabel}
                  </label>
                  <input
                    id="convert-new-compare"
                    type="text"
                    placeholder={t.colorsSection.compareAtPricePlaceholder}
                    value={newColorCompareAtPrice}
                    onChange={(e) => setNewColorCompareAtPrice(e.target.value)}
                    className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink font-mono shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-muted mb-2">
                  {t.colorsSection.newColorSwatch}
                </span>
                <ColorSwatchPicker
                  id="convert-new-swatch"
                  value={newColorHex}
                  onChange={setNewColorHex}
                  sourceFile={newColorFiles[0] ?? null}
                  locale={locale}
                />
              </div>

              {/* Fotos del segundo color */}
              <div className="space-y-2">
                <label className="block text-xs font-medium uppercase tracking-wider text-muted">
                  {t.colorsSection.photosLabel}
                </label>
                {previewUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2.5">
                    {previewUrls.map((url, idx) => (
                      <div
                        key={url}
                        className="relative h-16 w-16 overflow-hidden rounded-md border border-line bg-surface"
                      >
                        <Image
                          src={url}
                          alt={`Preview ${idx + 1}`}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/70 text-white flex items-center justify-center text-2xs hover:bg-red-600 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <label className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-dashed border-line bg-surface/20 px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-brand transition-colors cursor-pointer gap-2">
                    <span>📷</span>
                    <span>{t.colorsSection.photosLabel}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFilesChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Stock por talla */}
              {variants.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3">
                  <span className="block text-xs font-medium uppercase tracking-wider text-muted">
                    {t.colorsSection.stockBySizeTitle}
                  </span>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                    {variants.map((v) => (
                      <div key={v.id}>
                        <label
                          htmlFor={`stock-v-${v.id}`}
                          className="block text-xs font-medium text-ink truncate text-center mb-1"
                        >
                          {v.title}
                        </label>
                        <input
                          id={`stock-v-${v.id}`}
                          type="number"
                          min="0"
                          step="1"
                          value={newColorStock[v.title] ?? 0}
                          onChange={(e) =>
                            setNewColorStock((prev) => ({
                              ...prev,
                              [v.title]: parseInt(e.target.value || "0", 10),
                            }))
                          }
                          className="block min-h-[44px] w-full rounded-md border border-line bg-white px-2 py-1 text-center font-mono text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface cursor-pointer"
          >
            {t.colorsSection.cancel}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-brand-hover disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isPending
              ? t.colorsSection.submitting
              : t.colorsSection.submitConvert}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Sección Completa de Tallas (Tabla + Nueva Talla)
// ---------------------------------------------------------------------------
export interface ProductSizesSectionProps {
  productId: string;
  variants: VariantItemData[];
  locale?: Locale;
  t: AdminCatalogMessages;
}

export function ProductSizesSection({
  productId,
  variants,
  locale = "es",
  t,
}: ProductSizesSectionProps) {
  const [showConvert, setShowConvert] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.sizesSection.title}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {t.sizesSection.description}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowConvert(!showConvert)}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors cursor-pointer"
        >
          {t.colorsSection.convertToColorsButton}
        </button>
      </div>

      {showConvert && (
        <ConvertToColorsPanel
          productId={productId}
          variants={variants}
          locale={locale}
          t={t}
          onClose={() => setShowConvert(false)}
        />
      )}

      {variants.length === 0 ? (
        <div className="rounded-lg border border-line bg-white p-6 text-center text-sm text-muted shadow-xs">
          {t.sizesSection.empty}
        </div>
      ) : (
        <>
          {/* Tarjetas en móvil (< md) */}
          <div className="space-y-3 md:hidden">
            {variants.map((v) => (
              <VariantCard key={v.id} productId={productId} variant={v} t={t} />
            ))}
          </div>

          {/* Tabla en escritorio (>= md) */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
            <table className="min-w-full divide-y divide-line text-left text-sm">
              <thead className="bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {t.sizesSection.table.title}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.sizesSection.table.priceAud}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.sizesSection.table.compareAtPrice}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.sizesSection.table.available}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {t.sizesSection.table.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-white">
                {variants.map((v) => (
                  <VariantRow key={v.id} productId={productId} variant={v} t={t} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <NewVariantForm productId={productId} variants={variants} t={t} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Opciones Avanzadas (Slug + Archivar)
// ---------------------------------------------------------------------------
export interface ProductAdvancedOptionsProps {
  productId: string;
  slug: string;
  status: string;
  t: AdminCatalogMessages;
}

export function ProductAdvancedOptions({
  productId,
  slug,
  status,
  t,
}: ProductAdvancedOptionsProps) {
  const [slugState, slugFormAction, slugPending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(updateProductSlugAction, null);

  const [archiveState, archiveFormAction, archivePending] = useActionState<
    AdminCatalogActionState,
    FormData
  >(setProductStatusAction, null);

  const handleArchiveSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!window.confirm(t.advancedOptions.archiveConfirm)) {
      e.preventDefault();
    }
  };

  const isArchived = status === "archived";

  return (
    <details className="group rounded-lg border border-line bg-white shadow-xs">
      <summary className="flex cursor-pointer items-center justify-between p-6 list-none font-semibold text-xs uppercase tracking-wider text-muted hover:text-ink">
        <span>{t.advancedOptions.title}</span>
        <span className="text-sm font-normal text-muted group-open:rotate-180 transition-transform">
          ▼
        </span>
      </summary>

      <div className="border-t border-line p-6 space-y-8">
        {/* Dirección web (slug) */}
        <div className="space-y-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.advancedOptions.slugTitle}
            </h3>
            <p className="mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2.5">
              {t.advancedOptions.slugWarning}
            </p>
          </div>

          {slugState?.error && (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              role="alert"
            >
              {slugState.error}
            </div>
          )}

          {slugState?.success && (
            <div
              className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              role="status"
            >
              {t.advancedOptions.slugSuccess}
            </div>
          )}

          <form action={slugFormAction} className="space-y-3">
            <input type="hidden" name="productId" value={productId} />

            <div className="max-w-md">
              <label
                htmlFor="adv-slug"
                className="block text-xs font-medium uppercase tracking-wider text-muted"
              >
                {t.advancedOptions.slugLabel}
              </label>
              <input
                id="adv-slug"
                name="slug"
                type="text"
                required
                maxLength={120}
                defaultValue={slug}
                disabled={slugPending}
                className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 font-mono text-xs sm:text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
              />
            </div>

            <button
              type="submit"
              disabled={slugPending}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 disabled:opacity-50 cursor-pointer"
            >
              {slugPending
                ? t.advancedOptions.savingSlug
                : t.advancedOptions.saveSlug}
            </button>
          </form>
        </div>

        {/* Archivar producto */}
        <div className="border-t border-line pt-6 space-y-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.advancedOptions.archiveTitle}
            </h3>
            <p className="mt-1 text-xs text-muted">
              {t.advancedOptions.archiveDescription}
            </p>
          </div>

          {archiveState?.error && (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              role="alert"
            >
              {archiveState.error}
            </div>
          )}

          {archiveState?.success && (
            <div
              className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              role="status"
            >
              {t.visibility.statusSuccess}
            </div>
          )}

          {isArchived ? (
            <div>
              <p className="text-xs text-muted italic mb-3">
                {t.advancedOptions.archivedNotice}
              </p>
              <form action={archiveFormAction}>
                <input type="hidden" name="productId" value={productId} />
                <input type="hidden" name="status" value="draft" />
                <button
                  type="submit"
                  disabled={archivePending}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 disabled:opacity-50 cursor-pointer"
                >
                  {t.visibility.restore}
                </button>
              </form>
            </div>
          ) : (
            <form action={archiveFormAction} onSubmit={handleArchiveSubmit}>
              <input type="hidden" name="productId" value={productId} />
              <input type="hidden" name="status" value="archived" />
              <button
                type="submit"
                disabled={archivePending}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 shadow-xs transition-colors hover:bg-red-50 disabled:opacity-50 cursor-pointer"
              >
                {archivePending
                  ? t.productStatusActions.updating
                  : t.advancedOptions.archiveButton}
              </button>
            </form>
          )}
        </div>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------
// 8. Backward Compatibility: UpdateProductForm & ProductStatusActions
// ---------------------------------------------------------------------------
export interface UpdateProductFormProps {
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
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
        >
          {isPending
            ? t.updateProductForm.submittingButton
            : t.updateProductForm.submitButton}
        </button>
      </form>
    </div>
  );
}

export interface ProductStatusActionsProps {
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2.5 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 disabled:opacity-50 cursor-pointer"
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2.5 text-xs font-semibold text-red-700 shadow-xs transition-colors hover:bg-red-50 disabled:opacity-50 cursor-pointer"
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
// 9. Badge de Estado de Producto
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
// 10. Tarjeta de Producto para Móvil (< md) en /admin/products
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
