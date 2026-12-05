"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import {
  addColorAction,
  addColoredSizeAction,
  archiveColorAction,
  updateColorAction,
  type AdminColorActionState,
} from "@/actions/admin-product-colors";
import { ColorSwatchPicker } from "@/components/admin/ColorSwatchPicker";
import {
  AdjustStockPanel,
  type VariantItemData,
} from "@/components/admin/ProductCatalogComponents";
import type { ProductImageData } from "@/components/admin/ProductImages";
import { centsToPriceInput } from "@/lib/admin-catalog-form";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { AdminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import { formatAud } from "@/lib/money";
import type {
  ProductColorDataResult,
  ProductColorItem,
} from "@/lib/product-colors";
import { publicImageUrl } from "@/lib/product-image-utils";

export interface ProductColorsSectionProps {
  productId: string;
  colorData: ProductColorDataResult;
  images: ProductImageData[];
  locale: Locale;
  t: AdminCatalogMessages;
}

export function ProductColorsSection({
  productId,
  colorData,
  images,
  locale,
  t,
}: ProductColorsSectionProps) {
  const router = useRouter();
  const [activeModal, setActiveModal] = useState<"none" | "addColor" | "addSize">("none");
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [stockVariant, setStockVariant] = useState<{
    colorName: string;
    variant: VariantItemData;
  } | null>(null);

  const [isPending, startTransition] = useTransition();
  const [generalError, setGeneralError] = useState<string | null>(null);

  // Estados para "Agregar Color"
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#000000");
  const [newColorPrice, setNewColorPrice] = useState("");
  const [newColorCompareAtPrice, setNewColorCompareAtPrice] = useState("");
  const [newColorStock, setNewColorStock] = useState<Record<string, number>>({});
  const [newColorFiles, setNewColorFiles] = useState<File[]>([]);
  const [newColorPreviewUrls, setNewColorPreviewUrls] = useState<string[]>([]);
  const [addColorError, setAddColorError] = useState<string | null>(null);

  // Estados para "Agregar Talla"
  const [newSizeName, setNewSizeName] = useState("");
  const [newSizeStock, setNewSizeStock] = useState<Record<string, number>>({});
  const [addSizeError, setAddSizeError] = useState<string | null>(null);

  const handleOpenAddColor = () => {
    setAddColorError(null);
    setNewColorName("");
    setNewColorHex("#000000");
    const firstColor = colorData.colors[0];
    setNewColorPrice(firstColor ? centsToPriceInput(firstColor.priceCents) : "");
    setNewColorCompareAtPrice(
      firstColor?.compareAtPriceCents
        ? centsToPriceInput(firstColor.compareAtPriceCents)
        : "",
    );
    const initialStock: Record<string, number> = {};
    for (const s of colorData.sizes) {
      initialStock[s] = 0;
    }
    setNewColorStock(initialStock);
    newColorPreviewUrls.forEach((u) => URL.revokeObjectURL(u));
    setNewColorFiles([]);
    setNewColorPreviewUrls([]);
    setActiveModal("addColor");
  };

  const handleOpenAddSize = () => {
    setAddSizeError(null);
    setNewSizeName("");
    const initialStock: Record<string, number> = {};
    for (const c of colorData.colors) {
      initialStock[c.id] = 0;
    }
    setNewSizeStock(initialStock);
    setActiveModal("addSize");
  };

  const handleCloseModal = () => {
    newColorPreviewUrls.forEach((u) => URL.revokeObjectURL(u));
    setNewColorPreviewUrls([]);
    setNewColorFiles([]);
    setActiveModal("none");
  };

  const handleNewColorFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const added = Array.from(e.target.files);
    const urls = added.map((f) => URL.createObjectURL(f));
    setNewColorFiles((prev) => [...prev, ...added]);
    setNewColorPreviewUrls((prev) => [...prev, ...urls]);
    e.target.value = "";
  };

  const handleRemoveNewColorFile = (index: number) => {
    setNewColorFiles((prev) => prev.filter((_, i) => i !== index));
    setNewColorPreviewUrls((prev) => {
      const url = prev[index];
      if (url) URL.revokeObjectURL(url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleAddColorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddColorError(null);

    if (newColorFiles.length === 0) {
      setAddColorError(t.actions.COLOR_IMAGE_REQUIRED);
      return;
    }

    const formData = new FormData();
    formData.append("productId", productId);
    formData.append("name", newColorName);
    formData.append("hex", newColorHex);
    formData.append("price", newColorPrice);
    if (newColorCompareAtPrice) {
      formData.append("compareAtPrice", newColorCompareAtPrice);
    }
    formData.append("stockBySize", JSON.stringify(newColorStock));
    newColorFiles.forEach((f) => formData.append("photos", f));

    startTransition(async () => {
      const res = await addColorAction(formData);
      if (res?.error) {
        setAddColorError(res.error);
      } else {
        router.refresh();
        handleCloseModal();
      }
    });
  };

  const handleAddSizeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddSizeError(null);

    const formData = new FormData();
    formData.append("productId", productId);
    formData.append("size", newSizeName);
    formData.append("stockByColor", JSON.stringify(newSizeStock));

    startTransition(async () => {
      const res = await addColoredSizeAction(formData);
      if (res?.error) {
        setAddSizeError(res.error);
      } else {
        router.refresh();
        handleCloseModal();
      }
    });
  };

  const handleArchiveColor = (color: ProductColorItem) => {
    if (!window.confirm(t.colorsSection.archiveColorConfirm)) {
      return;
    }
    setGeneralError(null);
    startTransition(async () => {
      const res = await archiveColorAction({
        productId,
        colorValueId: color.id,
      });
      if (res?.error) {
        setGeneralError(res.error);
      } else {
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Encabezado de la sección */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.colorsSection.title}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {t.colorsSection.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenAddColor}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover cursor-pointer"
          >
            + {t.colorsSection.addColorButton}
          </button>
          <button
            type="button"
            onClick={handleOpenAddSize}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors cursor-pointer"
          >
            + {t.colorsSection.addSizeButton}
          </button>
        </div>
      </div>

      {generalError && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          role="alert"
        >
          {generalError}
        </div>
      )}

      {/* Modal / Panel: Agregar Color */}
      {activeModal === "addColor" && (
        <div className="rounded-lg border border-line bg-surface/30 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.colorsSection.addColorTitle}
            </h3>
            <button
              type="button"
              onClick={handleCloseModal}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink cursor-pointer"
            >
              {t.colorsSection.close}
            </button>
          </div>

          {addColorError && (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              role="alert"
            >
              {addColorError}
            </div>
          )}

          <form onSubmit={handleAddColorSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="new-color-name"
                  className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
                >
                  {t.colorsSection.nameLabel}
                </label>
                <input
                  id="new-color-name"
                  type="text"
                  required
                  placeholder={t.colorsSection.namePlaceholder}
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div>
                <label
                  htmlFor="new-color-price"
                  className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
                >
                  {t.colorsSection.priceLabel}
                </label>
                <input
                  id="new-color-price"
                  type="text"
                  required
                  placeholder={t.colorsSection.pricePlaceholder}
                  value={newColorPrice}
                  onChange={(e) => setNewColorPrice(e.target.value)}
                  className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink font-mono shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div>
                <label
                  htmlFor="new-color-compare"
                  className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
                >
                  {t.colorsSection.compareAtPriceLabel}
                </label>
                <input
                  id="new-color-compare"
                  type="text"
                  placeholder={t.colorsSection.compareAtPricePlaceholder}
                  value={newColorCompareAtPrice}
                  onChange={(e) => setNewColorCompareAtPrice(e.target.value)}
                  className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink font-mono shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>
            </div>

            {/* Selector de color */}
            <div className="rounded-md border border-line bg-white p-4">
              <span className="block text-xs font-semibold uppercase tracking-wider text-muted mb-2">
                {t.colorsSection.existingColorSwatch}
              </span>
              <ColorSwatchPicker
                id="add-color-swatch"
                value={newColorHex}
                onChange={setNewColorHex}
                sourceFile={newColorFiles[0] ?? null}
                locale={locale}
              />
            </div>

            {/* Fotos (al menos 1) */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-muted">
                  {t.colorsSection.photosLabel}
                </label>
                <p className="mt-0.5 text-xs text-muted">
                  {t.colorsSection.photosHelp}
                </p>
              </div>

              {newColorPreviewUrls.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {newColorPreviewUrls.map((url, idx) => (
                    <div
                      key={url}
                      className="relative h-20 w-20 overflow-hidden rounded-md border border-line bg-white shadow-xs group"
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
                        onClick={() => handleRemoveNewColorFile(idx)}
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center text-xs font-bold hover:bg-red-600 transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-dashed border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:border-brand transition-colors cursor-pointer gap-2">
                  <span>📷</span>
                  <span>{t.colorsSection.photosLabel}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleNewColorFilesChange}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* Stock por talla */}
            {colorData.sizes.length > 0 && (
              <div className="space-y-2 border-t border-line pt-3">
                <span className="block text-xs font-medium uppercase tracking-wider text-muted">
                  {t.colorsSection.stockBySizeTitle}
                </span>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {colorData.sizes.map((sizeName) => (
                    <div key={sizeName}>
                      <label
                        htmlFor={`stock-input-${sizeName}`}
                        className="block text-xs font-medium text-ink truncate text-center mb-1"
                      >
                        {sizeName}
                      </label>
                      <input
                        id={`stock-input-${sizeName}`}
                        type="number"
                        min="0"
                        step="1"
                        value={newColorStock[sizeName] ?? 0}
                        onChange={(e) =>
                          setNewColorStock((prev) => ({
                            ...prev,
                            [sizeName]: parseInt(e.target.value || "0", 10),
                          }))
                        }
                        className="block min-h-[44px] w-full rounded-md border border-line bg-white px-2 py-1 text-center font-mono text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleCloseModal}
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
                  : t.colorsSection.submitAddColor}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal / Panel: Agregar Talla */}
      {activeModal === "addSize" && (
        <div className="rounded-lg border border-line bg-surface/30 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.colorsSection.addSizeTitle}
            </h3>
            <button
              type="button"
              onClick={handleCloseModal}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-medium text-muted hover:text-ink cursor-pointer"
            >
              {t.colorsSection.close}
            </button>
          </div>

          {addSizeError && (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              role="alert"
            >
              {addSizeError}
            </div>
          )}

          <form onSubmit={handleAddSizeSubmit} className="space-y-4">
            <div className="max-w-xs">
              <label
                htmlFor="new-size-name"
                className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
              >
                {t.colorsSection.sizeLabel}
              </label>
              <input
                id="new-size-name"
                type="text"
                required
                placeholder={t.colorsSection.sizePlaceholder}
                value={newSizeName}
                onChange={(e) => setNewSizeName(e.target.value)}
                className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </div>

            {/* Unidades por cada color */}
            <div className="space-y-2 border-t border-line pt-3">
              <span className="block text-xs font-medium uppercase tracking-wider text-muted">
                {t.colorsSection.stockByColorTitle}
              </span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                {colorData.colors.map((c) => (
                  <div key={c.id}>
                    <div className="flex items-center justify-center gap-1.5 mb-1">
                      <span
                        className="inline-block h-3.5 w-3.5 rounded-full border border-line shrink-0"
                        style={{ backgroundColor: c.hex || "#000000" }}
                      />
                      <span className="text-xs font-medium text-ink truncate">
                        {c.name}
                      </span>
                    </div>
                    <input
                      id={`size-stock-${c.id}`}
                      type="number"
                      min="0"
                      step="1"
                      value={newSizeStock[c.id] ?? 0}
                      onChange={(e) =>
                        setNewSizeStock((prev) => ({
                          ...prev,
                          [c.id]: parseInt(e.target.value || "0", 10),
                        }))
                      }
                      className="block min-h-[44px] w-full rounded-md border border-line bg-white px-2 py-1 text-center font-mono text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleCloseModal}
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
                  : t.colorsSection.submitAddSize}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tarjetas por color activo */}
      {colorData.colors.length === 0 ? (
        <div className="rounded-lg border border-line bg-white p-6 text-center text-sm text-muted shadow-xs">
          {t.colorsSection.empty}
        </div>
      ) : (
        <div className="space-y-6">
          {colorData.colors.map((color) => {
            const colorImages = images.filter(
              (img) =>
                img.colorValueId === color.id ||
                color.imageIds.includes(img.id),
            );
            const firstPhotoUrl = colorImages[0]
              ? publicImageUrl(colorImages[0].storagePath)
              : null;
            const hasNoPhotos = colorImages.length === 0;

            return (
              <div
                key={color.id}
                className="rounded-lg border border-line bg-white p-5 sm:p-6 shadow-xs space-y-5"
              >
                {/* Cabecera de la tarjeta del color */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-block h-6 w-6 rounded-full border border-line shadow-xs shrink-0"
                      style={{ backgroundColor: color.hex || "#000000" }}
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="text-base font-bold text-ink">
                        {color.name}
                      </h3>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="font-mono text-sm font-bold text-ink">
                          {formatAud(color.priceCents)}
                        </span>
                        {color.compareAtPriceCents !== null && (
                          <span className="font-mono text-xs text-muted line-through">
                            {formatAud(color.compareAtPriceCents)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingColorId(
                          editingColorId === color.id ? null : color.id,
                        )
                      }
                      className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-brand bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors cursor-pointer"
                    >
                      {t.colorsSection.editColor}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleArchiveColor(color)}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {t.colorsSection.archiveColor}
                    </button>
                  </div>
                </div>

                {/* Aviso si no tiene fotos */}
                {hasNoPhotos && (
                  <div
                    className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
                    role="alert"
                  >
                    ⚠️ {t.colorsSection.missingPhotosNotice}
                  </div>
                )}

                {/* Miniaturas de fotos */}
                {colorImages.length > 0 && (
                  <div className="flex flex-wrap gap-2.5">
                    {colorImages.map((img, idx) => (
                      <div
                        key={img.id}
                        className="relative h-14 w-14 overflow-hidden rounded-md border border-line bg-surface"
                      >
                        <Image
                          src={publicImageUrl(img.storagePath)}
                          alt={img.altText || `${color.name} #${idx + 1}`}
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Formulario en línea: Editar Color */}
                {editingColorId === color.id && (
                  <EditColorInlinePanel
                    productId={productId}
                    color={color}
                    sourceUrl={firstPhotoUrl}
                    locale={locale}
                    t={t}
                    onClose={() => setEditingColorId(null)}
                  />
                )}

                {/* Tabla de tallas para este color */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium uppercase tracking-wider text-muted">
                    {t.sizesSection.title}
                  </span>

                  {color.variants.length === 0 ? (
                    <p className="text-xs text-muted italic">
                      {t.sizesSection.empty}
                    </p>
                  ) : (
                    <>
                      {/* Móvil (< md) */}
                      <div className="space-y-2 md:hidden">
                        {color.variants.map((v) => {
                          const isOutOfStock = v.stockAvailable <= 0;
                          return (
                            <div
                              key={v.id}
                              className="flex items-center justify-between rounded-md border border-line bg-surface/20 p-3"
                            >
                              <div>
                                <span className="font-semibold text-sm text-ink">
                                  {v.size}
                                </span>
                                <div className="mt-0.5">
                                  {isOutOfStock ? (
                                    <span className="inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 text-2xs font-semibold text-red-700 border border-red-200">
                                      {t.colorsSection.outOfStock}
                                    </span>
                                  ) : (
                                    <span className="font-mono text-xs text-ink">
                                      {format(t.colorsSection.unitsAvailable, {
                                        count: v.stockAvailable,
                                      })}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setStockVariant({
                                    colorName: color.name,
                                    variant: {
                                      id: v.id,
                                      sku: "",
                                      title: `${color.name} / ${v.size}`,
                                      priceCents: color.priceCents,
                                      compareAtPriceCents: color.compareAtPriceCents,
                                      stockOnHand: v.stockOnHand ?? v.stockAvailable,
                                      stockReserved: v.stockReserved ?? 0,
                                      stockAvailable: v.stockAvailable,
                                      status: "active",
                                    },
                                  })
                                }
                                className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-brand bg-white px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand/5 transition-colors cursor-pointer"
                              >
                                {t.sizesSection.actions.adjustStock}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {/* Escritorio (>= md) */}
                      <div className="hidden md:block overflow-x-auto rounded-md border border-line">
                        <table className="min-w-full divide-y divide-line text-left text-xs">
                          <thead className="bg-surface/50 font-semibold uppercase tracking-wider text-muted">
                            <tr>
                              <th className="px-4 py-2.5">
                                {t.sizesSection.table.title}
                              </th>
                              <th className="px-4 py-2.5">
                                {t.sizesSection.table.available}
                              </th>
                              <th className="px-4 py-2.5 text-right">
                                {t.sizesSection.table.actions}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line bg-white">
                            {color.variants.map((v) => {
                              const isOutOfStock = v.stockAvailable <= 0;
                              return (
                                <tr key={v.id} className="hover:bg-surface/30">
                                  <td className="px-4 py-2.5 font-medium text-ink">
                                    {v.size}
                                  </td>
                                  <td className="px-4 py-2.5">
                                    {isOutOfStock ? (
                                      <span className="inline-flex items-center rounded bg-red-50 px-2 py-0.5 text-2xs font-semibold text-red-700 border border-red-200">
                                        {t.colorsSection.outOfStock}
                                      </span>
                                    ) : (
                                      <span className="font-mono font-medium text-ink">
                                        {v.stockAvailable}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStockVariant({
                                          colorName: color.name,
                                          variant: {
                                            id: v.id,
                                            sku: "",
                                            title: `${color.name} / ${v.size}`,
                                            priceCents: color.priceCents,
                                            compareAtPriceCents: color.compareAtPriceCents,
                                            stockOnHand: v.stockOnHand ?? v.stockAvailable,
                                            stockReserved: v.stockReserved ?? 0,
                                            stockAvailable: v.stockAvailable,
                                            status: "active",
                                          },
                                        })
                                      }
                                      className="inline-flex min-h-[36px] items-center justify-center rounded-md border border-brand bg-white px-3 py-1 text-xs font-semibold text-brand hover:bg-brand/5 transition-colors cursor-pointer"
                                    >
                                      {t.sizesSection.actions.adjustStock}
                                    </button>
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
              </div>
            );
          })}
        </div>
      )}

      {/* Modal / Panel flotante para Ajustar Stock */}
      {stockVariant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
            <AdjustStockPanel
              productId={productId}
              variant={stockVariant.variant}
              t={t}
              onClose={() => setStockVariant(null)}
              idPrefix={`stock-color-${stockVariant.variant.id}`}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface EditColorInlinePanelProps {
  productId: string;
  color: ProductColorItem;
  sourceUrl: string | null;
  locale: Locale;
  t: AdminCatalogMessages;
  onClose: () => void;
}

function EditColorInlinePanel({
  productId,
  color,
  sourceUrl,
  locale,
  t,
  onClose,
}: EditColorInlinePanelProps) {
  const router = useRouter();
  const [name, setName] = useState(color.name);
  const [hex, setHex] = useState(color.hex || "#000000");
  const [price, setPrice] = useState(centsToPriceInput(color.priceCents));
  const [compareAtPrice, setCompareAtPrice] = useState(
    color.compareAtPriceCents
      ? centsToPriceInput(color.compareAtPriceCents)
      : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const formData = new FormData();
    formData.append("productId", productId);
    formData.append("colorValueId", color.id);
    formData.append("name", name);
    formData.append("hex", hex);
    formData.append("price", price);
    if (compareAtPrice) {
      formData.append("compareAtPrice", compareAtPrice);
    }

    startTransition(async () => {
      const res = await updateColorAction(formData);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
        onClose();
      }
    });
  };

  return (
    <div className="rounded-md border border-line bg-surface/30 p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-line pb-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {format(t.colorsSection.editColorTitle, { name: color.name })}
        </h4>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-muted hover:text-ink cursor-pointer"
        >
          {t.colorsSection.close}
        </button>
      </div>

      {error && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
          role="alert"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`edit-name-${color.id}`}
              className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
            >
              {t.colorsSection.nameLabel}
            </label>
            <input
              id={`edit-name-${color.id}`}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor={`edit-price-${color.id}`}
              className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
            >
              {t.colorsSection.priceLabel}
            </label>
            <input
              id={`edit-price-${color.id}`}
              type="text"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink font-mono shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor={`edit-compare-${color.id}`}
              className="block text-xs font-medium uppercase tracking-wider text-muted mb-1"
            >
              {t.colorsSection.compareAtPriceLabel}
            </label>
            <input
              id={`edit-compare-${color.id}`}
              type="text"
              value={compareAtPrice}
              onChange={(e) => setCompareAtPrice(e.target.value)}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink font-mono shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>
        </div>

        {/* ColorSwatchPicker con sugerencia de la primera foto */}
        <div className="rounded-md border border-line bg-white p-3">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted mb-2">
            {t.colorsSection.existingColorSwatch}
          </span>
          <ColorSwatchPicker
            id={`edit-swatch-${color.id}`}
            value={hex}
            onChange={setHex}
            sourceUrl={sourceUrl}
            locale={locale}
          />
        </div>

        <p className="text-xs text-muted italic">
          {t.colorsSection.priceUpdateHelp}
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-line bg-white px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface cursor-pointer"
          >
            {t.colorsSection.cancel}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-brand px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-brand-hover disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isPending
              ? t.colorsSection.submitting
              : t.colorsSection.submitEditColor}
          </button>
        </div>
      </form>
    </div>
  );
}
