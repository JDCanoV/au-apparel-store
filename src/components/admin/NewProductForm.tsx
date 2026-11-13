"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";

import { createProductAction, type CreateProductActionState } from "@/actions/admin-product-new";
import { categoryDisplayName, type CategoryWithProductCount } from "@/lib/admin-categories";
import type { Locale } from "@/lib/i18n/config";
import type { AdminProductNewMessages } from "@/lib/i18n/messages/admin-product-new";

interface NewProductFormProps {
  t: AdminProductNewMessages;
  locale: Locale;
  categories: CategoryWithProductCount[];
}

interface SizeRow {
  id: string;
  size: string;
  quantity: number | string;
}

export function NewProductForm({ t, locale, categories }: NewProductFormProps) {
  const [state, formAction, isPending] = useActionState<
    CreateProductActionState,
    FormData
  >(createProductAction, null);

  // Estado para filas dinámicas de tallas
  const [sizes, setSizes] = useState<SizeRow[]>([
    { id: "1", size: "S", quantity: 0 },
    { id: "2", size: "M", quantity: 0 },
    { id: "3", size: "L", quantity: 0 },
  ]);

  // Estado para foto de portada y preview
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);

  // Estado para radio de publicación
  const [status, setStatus] = useState<"active" | "draft">("active");

  const handleAddSize = () => {
    setSizes((prev) => [
      ...prev,
      { id: String(Date.now() + Math.random()), size: "", quantity: 0 },
    ]);
  };

  const handleRemoveSize = (id: string) => {
    if (sizes.length <= 1) return;
    setSizes((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSizeChange = (id: string, field: "size" | "quantity", value: string) => {
    setSizes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
    );
  };

  const handleSingleSizeShortcut = () => {
    setSizes([
      { id: "single", size: t.sizes.singleSizeDefault, quantity: 0 },
    ]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFileName(file.name);
      const url = URL.createObjectURL(file);
      setImagePreview(url);
    } else {
      setImagePreview(null);
      setImageFileName(null);
    }
  };

  const handleRemoveFile = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setImagePreview(null);
    setImageFileName(null);
  };

  const serializedSizes = JSON.stringify(
    sizes.map((s) => ({
      size: s.size,
      quantity: typeof s.quantity === "number" ? s.quantity : parseInt(s.quantity, 10) || 0,
    })),
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => {
          formAction(formData);
        });
      }}
      className="space-y-8"
    >
      {/* Alerta de error general */}
      {state?.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-xs"
        >
          <div className="font-semibold">{state.error}</div>
        </div>
      )}

      {/* Alerta de advertencia (si la imagen falló pero el producto se creó) */}
      {state?.warning && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 shadow-xs space-y-3"
        >
          <div className="font-medium">{state.warning}</div>
          {state.productId && (
            <Link
              href={`/admin/products/${state.productId}`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
            >
              {t.actions.viewCreatedProduct}
            </Link>
          )}
        </div>
      )}

      {/* Input oculto con tallas serializadas */}
      <input type="hidden" name="sizes" value={serializedSizes} />

      {/* 1. Datos Principales */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t.sections.details}
        </h2>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="title"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.nameLabel} <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              id="title"
              name="title"
              required
              autoFocus
              placeholder={t.fields.namePlaceholder}
              className="w-full min-h-[44px] rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="description"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.descriptionLabel}
            </label>
            <textarea
              id="description"
              name="description"
              rows={3}
              placeholder={t.fields.descriptionPlaceholder}
              className="w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>
        </div>
      </section>

      {/* 2. Precio */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t.sections.pricing}
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="price"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.priceLabel} <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
                $
              </span>
              <input
                type="text"
                id="price"
                name="price"
                required
                inputMode="decimal"
                placeholder={t.fields.pricePlaceholder}
                className="w-full min-h-[44px] rounded-md border border-line bg-white pl-8 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand font-mono"
              />
            </div>
            <p className="mt-1.5 text-xs text-muted">{t.fields.priceHelp}</p>
          </div>

          <div>
            <label
              htmlFor="compareAtPrice"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.compareAtPriceLabel}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
                $
              </span>
              <input
                type="text"
                id="compareAtPrice"
                name="compareAtPrice"
                inputMode="decimal"
                placeholder={t.fields.compareAtPricePlaceholder}
                className="w-full min-h-[44px] rounded-md border border-line bg-white pl-8 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand font-mono"
              />
            </div>
            <p className="mt-1.5 text-xs text-muted">{t.fields.compareAtPriceHelp}</p>
          </div>
        </div>
      </section>

      {/* 3. Tallas con stock inicial */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t.sections.sizes}
            </h2>
            <p className="mt-1 text-xs text-muted">{t.sizes.help}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSingleSizeShortcut}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand/40 bg-white px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand/5 transition-colors cursor-pointer"
            >
              {t.sizes.singleSizeShortcut}
            </button>
            <button
              type="button"
              onClick={handleAddSize}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer"
            >
              {t.sizes.addSizeButton}
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {/* Encabezado visible de columnas */}
          <div className="flex items-center gap-3 px-2 sm:px-3 text-xs font-semibold uppercase tracking-wider text-muted">
            <span className="flex-1">{t.sizes.sizeHeader}</span>
            <span className="w-28 sm:w-36 text-center">{t.sizes.quantityHeader}</span>
            <span className="w-[44px] shrink-0" aria-hidden="true" />
          </div>

          {sizes.map((item, index) => (
            <div
              key={item.id}
              className="flex items-center gap-3 rounded-md border border-line bg-surface/30 p-2 sm:p-3"
            >
              <div className="flex-1">
                <label
                  htmlFor={`size-name-${item.id}`}
                  className="sr-only"
                >
                  {t.sizes.sizeHeader} #{index + 1}
                </label>
                <input
                  type="text"
                  id={`size-name-${item.id}`}
                  value={item.size}
                  required
                  placeholder={t.sizes.sizePlaceholder}
                  onChange={(e) => handleSizeChange(item.id, "size", e.target.value)}
                  className="w-full min-h-[44px] rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand font-medium"
                />
              </div>

              <div className="w-28 sm:w-36">
                <label
                  htmlFor={`size-qty-${item.id}`}
                  className="sr-only"
                >
                  {t.sizes.quantityHeader} #{index + 1}
                </label>
                <input
                  type="number"
                  id={`size-qty-${item.id}`}
                  min={0}
                  max={9999}
                  step={1}
                  required
                  value={item.quantity}
                  onChange={(e) => handleSizeChange(item.id, "quantity", e.target.value)}
                  className="w-full min-h-[44px] rounded-md border border-line bg-white px-3 py-2 text-sm text-ink text-center focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand font-mono font-medium"
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => handleRemoveSize(item.id)}
                  disabled={sizes.length <= 1}
                  aria-label={`${t.sizes.removeAria} ${item.size || index + 1}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-line bg-white text-muted hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer text-sm font-bold"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Categorías */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.sections.categories}
          </h2>
          <p className="mt-1 text-xs text-muted">{t.categories.help}</p>
        </div>

        {categories.length === 0 ? (
          <p className="text-xs text-muted">{t.categories.empty}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {categories.map((cat) => {
              const displayName = categoryDisplayName(cat, locale);
              return (
                <label
                  key={cat.id}
                  className="flex min-h-[44px] items-center gap-3 rounded-md border border-line bg-surface/30 px-3 py-2 text-xs font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
                >
                  <input
                    type="checkbox"
                    name="categoryIds"
                    value={cat.id}
                    className="h-4 w-4 rounded border-line text-brand focus:ring-brand accent-[#502F1D]"
                  />
                  <span>{displayName}</span>
                </label>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Foto de Portada (Opcional, 1 archivo) */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.sections.image}
          </h2>
          <p className="mt-1 text-xs text-muted">{t.image.help}</p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          id="coverImage"
          name="coverImage"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="sr-only"
        />

        {imagePreview ? (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-lg border border-line bg-surface/30 p-4">
            <div className="relative h-24 w-24 overflow-hidden rounded-md border border-line bg-white shadow-xs shrink-0">
              <Image
                src={imagePreview}
                alt={imageFileName ?? "Cover preview"}
                fill
                unoptimized
                className="object-cover"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <p className="text-xs font-medium text-ink truncate">
                {imageFileName}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface transition-colors cursor-pointer"
                >
                  {t.image.changeButton}
                </button>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  {t.image.removeButton}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-dashed border-line bg-surface/20 px-5 py-3 text-xs font-semibold text-ink hover:border-brand hover:bg-surface transition-colors cursor-pointer gap-2"
            >
              <span>📷</span>
              <span>{t.image.uploadButton}</span>
            </button>
          </div>
        )}
      </section>

      {/* 6. Estado de Publicación */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t.sections.status}
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label
            className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
              status === "active"
                ? "border-brand bg-brand/5"
                : "border-line bg-white hover:bg-surface"
            }`}
          >
            <input
              type="radio"
              name="status"
              value="active"
              checked={status === "active"}
              onChange={() => setStatus("active")}
              className="mt-1 h-4 w-4 text-brand focus:ring-brand accent-[#502F1D]"
            />
            <div>
              <div className="text-sm font-semibold text-ink">
                {t.status.publishNow}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {t.status.publishNowDesc}
              </div>
            </div>
          </label>

          <label
            className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
              status === "draft"
                ? "border-brand bg-brand/5"
                : "border-line bg-white hover:bg-surface"
            }`}
          >
            <input
              type="radio"
              name="status"
              value="draft"
              checked={status === "draft"}
              onChange={() => setStatus("draft")}
              className="mt-1 h-4 w-4 text-brand focus:ring-brand accent-[#502F1D]"
            />
            <div>
              <div className="text-sm font-semibold text-ink">
                {t.status.saveDraft}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {t.status.saveDraftDesc}
              </div>
            </div>
          </label>
        </div>
      </section>

      {/* 7. Botones de acción final */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-4 border-t border-line">
        <Link
          href="/admin/products"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-5 py-3 text-sm font-medium text-ink hover:bg-surface transition-colors"
        >
          {t.actions.cancel}
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-6 py-3 text-sm font-medium text-white shadow-xs hover:bg-brand-hover disabled:opacity-50 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          {isPending ? t.actions.submitting : t.actions.submit}
        </button>
      </div>
    </form>
  );
}
