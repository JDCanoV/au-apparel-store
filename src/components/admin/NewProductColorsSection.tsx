"use client";

import Image from "next/image";

import { ColorSwatchPicker } from "@/components/admin/ColorSwatchPicker";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import type { AdminProductNewMessages } from "@/lib/i18n/messages/admin-product-new";
import { normalizeHex } from "@/lib/product-colors";
import { validateImageFile } from "@/lib/product-image-utils";

export interface ColorBlock {
  id: string;
  name: string;
  hex: string;
  price: string;
  compareAtPrice: string;
  stockBySize: Record<string, string | number>;
  files: File[];
  previewUrls: string[];
}

export interface ValidatedProcessedColor {
  name: string;
  hex: string;
  price: string;
  compareAtPrice?: string;
  stockBySize: Record<string, number>;
}

export function validateColorsSection(
  colors: ColorBlock[],
  cleanSizeNames: string[],
  t: AdminProductNewMessages,
): { error?: string; processedColors?: ValidatedProcessedColor[] } {
  if (colors.length === 0) {
    return { error: t.errors.atLeastOneColor };
  }

  const seenColorNames = new Set<string>();
  const processedColors: ValidatedProcessedColor[] = [];

  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    const colorName = c.name.trim();

    if (!colorName) {
      return { error: t.errors.colorNameRequired };
    }

    const lowerColor = colorName.toLowerCase();
    if (seenColorNames.has(lowerColor)) {
      return { error: t.errors.duplicateColors };
    }
    seenColorNames.add(lowerColor);

    const normHex = normalizeHex(c.hex);
    if (!normHex) {
      return { error: t.errors.colorHexInvalid };
    }

    const priceCents = parsePriceToCents(c.price);
    if (priceCents === null || priceCents < 0) {
      return { error: t.errors.colorPriceInvalid };
    }

    if (c.compareAtPrice.trim()) {
      const compCents = parsePriceToCents(c.compareAtPrice);
      if (compCents === null || compCents < 0) {
        return { error: t.errors.colorCompareAtPriceInvalid };
      }
      if (compCents <= priceCents) {
        return { error: t.errors.colorCompareAtPriceLower };
      }
    }

    // Al menos 1 foto obligatoria por color
    if (c.files.length === 0) {
      return { error: t.errors.colorPhotoRequired };
    }

    // Validar cada foto con validateImageFile
    for (const file of c.files) {
      const errCode = validateImageFile({ type: file.type, size: file.size });
      if (errCode) {
        if (errCode === "SIZE_EXCEEDED") {
          return { error: t.errors.imageSizeExceeded };
        } else if (errCode === "UNSUPPORTED_TYPE") {
          return { error: t.errors.imageUnsupportedType };
        } else {
          return { error: t.errors.colorPhotoInvalid };
        }
      }
    }

    const stockBySize: Record<string, number> = {};
    for (const sizeName of cleanSizeNames) {
      const val = c.stockBySize[sizeName];
      const qty = typeof val === "number" ? val : parseInt(String(val || "0"), 10);
      if (Number.isNaN(qty) || qty < 0 || qty > 9999) {
        return { error: t.errors.colorQuantityInvalid };
      }
      stockBySize[sizeName] = qty;
    }

    processedColors.push({
      name: colorName,
      hex: normHex,
      price: c.price,
      compareAtPrice: c.compareAtPrice.trim() || undefined,
      stockBySize,
    });
  }

  return { processedColors };
}

export interface NewProductColorsSectionProps {
  colors: ColorBlock[];
  setColors: React.Dispatch<React.SetStateAction<ColorBlock[]>>;
  sizes: Array<{ id: string; size: string }>;
  locale: Locale;
  t: AdminProductNewMessages;
}

export function NewProductColorsSection({
  colors,
  setColors,
  sizes,
  locale,
  t,
}: NewProductColorsSectionProps) {
  const handleAddColor = () => {
    const newColorId = `color-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const initialStock: Record<string, number> = {};
    for (const s of sizes) {
      if (s.size.trim()) {
        initialStock[s.size.trim()] = 0;
      }
    }

    setColors((prev) => [
      ...prev,
      {
        id: newColorId,
        name: "",
        hex: "#000000",
        price: "",
        compareAtPrice: "",
        stockBySize: initialStock,
        files: [],
        previewUrls: [],
      },
    ]);
  };

  const handleRemoveColor = (id: string) => {
    if (colors.length <= 1) return;
    setColors((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) {
        target.previewUrls.forEach((url) => URL.revokeObjectURL(url));
      }
      return prev.filter((c) => c.id !== id);
    });
  };

  const handleColorFieldChange = (
    id: string,
    field: "name" | "hex" | "price" | "compareAtPrice",
    value: string,
  ) => {
    setColors((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)),
    );
  };

  const handleColorStockChange = (
    colorId: string,
    sizeName: string,
    quantityStr: string,
  ) => {
    setColors((prev) =>
      prev.map((c) => {
        if (c.id !== colorId) return c;
        const updatedStock = { ...c.stockBySize, [sizeName]: quantityStr };
        return { ...c, stockBySize: updatedStock };
      }),
    );
  };

  const handleColorPhotosAdd = (colorId: string, filesToAdd: FileList | null) => {
    if (!filesToAdd || filesToAdd.length === 0) return;

    const fileArray = Array.from(filesToAdd);
    const newUrls = fileArray.map((f) => URL.createObjectURL(f));

    setColors((prev) =>
      prev.map((c) => {
        if (c.id !== colorId) return c;
        return {
          ...c,
          files: [...c.files, ...fileArray],
          previewUrls: [...c.previewUrls, ...newUrls],
        };
      }),
    );
  };

  const handleRemoveColorPhoto = (colorId: string, photoIndex: number) => {
    setColors((prev) =>
      prev.map((c) => {
        if (c.id !== colorId) return c;
        const urlToRevoke = c.previewUrls[photoIndex];
        if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);

        return {
          ...c,
          files: c.files.filter((_, idx) => idx !== photoIndex),
          previewUrls: c.previewUrls.filter((_, idx) => idx !== photoIndex),
        };
      }),
    );
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.colors.sectionTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">{t.colors.sectionHelp}</p>
        </div>
        <button
          type="button"
          onClick={handleAddColor}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer"
        >
          {t.colors.addColorButton}
        </button>
      </div>

      {colors.length === 0 && (
        <p className="text-xs text-muted">{t.colors.colorEmpty}</p>
      )}

      {colors.map((colorBlock, cIndex) => (
        <div
          key={colorBlock.id}
          className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-6"
        >
          <div className="flex items-center justify-between border-b border-line pb-4">
            <h3 className="text-sm font-bold text-ink">
              {format(t.colors.colorCardTitle, {
                index: cIndex + 1,
                name: colorBlock.name || "—",
              })}
            </h3>
            {colors.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveColor(colorBlock.id)}
                aria-label={format(t.colors.removeColorAria, {
                  name: colorBlock.name || String(cIndex + 1),
                })}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                ✕ {t.colors.removeColorAria ? format(t.colors.removeColorAria, { name: "" }).replace(/[{}]/g, "") : "Quitar"}
              </button>
            )}
          </div>

          {/* Nombre y Selector de Color */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label
                htmlFor={`color-name-${colorBlock.id}`}
                className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
              >
                {t.colors.nameLabel} <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                id={`color-name-${colorBlock.id}`}
                value={colorBlock.name}
                required
                placeholder={t.colors.namePlaceholder}
                onChange={(e) =>
                  handleColorFieldChange(colorBlock.id, "name", e.target.value)
                }
                className="w-full min-h-[44px] rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand font-medium"
              />
            </div>

            <div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`color-price-${colorBlock.id}`}
                    className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                  >
                    {t.colors.priceLabel} <span className="text-red-600">*</span>
                  </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
                    $
                  </span>
                  <input
                    id={`color-price-${colorBlock.id}`}
                    type="text"
                    required
                    inputMode="decimal"
                    value={colorBlock.price}
                    placeholder={t.colors.pricePlaceholder}
                    onChange={(e) =>
                      handleColorFieldChange(colorBlock.id, "price", e.target.value)
                    }
                    className="w-full min-h-[44px] rounded-md border border-line bg-white pl-8 pr-3 py-2 text-sm text-ink font-mono focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>
                </div>
                <div>
                  <label
                    htmlFor={`color-compare-${colorBlock.id}`}
                    className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                  >
                    {t.colors.compareAtPriceLabel}
                  </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
                    $
                  </span>
                  <input
                    id={`color-compare-${colorBlock.id}`}
                    type="text"
                    inputMode="decimal"
                    value={colorBlock.compareAtPrice}
                    placeholder={t.colors.compareAtPricePlaceholder}
                    onChange={(e) =>
                      handleColorFieldChange(
                        colorBlock.id,
                        "compareAtPrice",
                        e.target.value,
                      )
                    }
                    className="w-full min-h-[44px] rounded-md border border-line bg-white pl-8 pr-3 py-2 text-sm text-ink font-mono focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>
                </div>
              </div>
            </div>
          </div>

          {/* ColorSwatchPicker */}
          <div className="rounded-md border border-line bg-surface/20 p-4">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              {t.swatchPicker.colorInputLabel}
            </span>
            <ColorSwatchPicker
              id={`swatch-${colorBlock.id}`}
              value={colorBlock.hex}
              onChange={(hex) => handleColorFieldChange(colorBlock.id, "hex", hex)}
              sourceFile={colorBlock.files[0] ?? null}
              locale={locale}
              t={t.swatchPicker}
            />
          </div>

          {/* Fotos del color (Mínimo 1 obligatoria) */}
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">
                {t.colors.photosTitle} <span className="text-red-600">*</span>
              </h4>
              <p className="mt-0.5 text-xs text-muted">{t.colors.photosHelp}</p>
            </div>

            {/* Vistas previas de miniaturas */}
            {colorBlock.previewUrls.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {colorBlock.previewUrls.map((url, pIdx) => (
                  <div
                    key={url}
                    className="relative h-20 w-20 overflow-hidden rounded-md border border-line bg-white shadow-xs group"
                  >
                    <Image
                      src={url}
                      alt={`Preview ${pIdx + 1}`}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveColorPhoto(colorBlock.id, pIdx)}
                      aria-label={format(t.colors.removePhotoAria, { index: pIdx + 1 })}
                      className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center text-xs font-bold hover:bg-red-600 transition-colors cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-dashed border-line bg-surface/20 px-4 py-2 text-xs font-semibold text-ink hover:border-brand hover:bg-surface transition-colors cursor-pointer gap-2">
                <span>📷</span>
                <span>{t.colors.uploadPhotosButton}</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    handleColorPhotosAdd(colorBlock.id, e.target.files);
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Unidades por talla para este color */}
          <div className="space-y-3 pt-2 border-t border-line">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
              {format(t.colors.stockHeader, { color: colorBlock.name || "—" })}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {sizes.map((s) => {
                const sizeName = s.size.trim();
                if (!sizeName) return null;
                const currentVal = colorBlock.stockBySize[sizeName] ?? 0;
                return (
                  <div key={s.id} className="space-y-1">
                    <label
                      htmlFor={`stock-${colorBlock.id}-${s.id}`}
                      className="block text-xs font-medium text-ink truncate text-center"
                    >
                      {sizeName}
                    </label>
                    <input
                      type="number"
                      id={`stock-${colorBlock.id}-${s.id}`}
                      min={0}
                      max={9999}
                      step={1}
                      required
                      value={currentVal}
                      onChange={(e) =>
                        handleColorStockChange(colorBlock.id, sizeName, e.target.value)
                      }
                      className="w-full min-h-[44px] rounded-md border border-line bg-white px-2 py-1 text-sm text-center font-mono font-medium focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
