"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { createProductWithColorsAction } from "@/actions/admin-product-colors";
import { createProductAction, type CreateProductActionState } from "@/actions/admin-product-new";
import { ColorSwatchPicker } from "@/components/admin/ColorSwatchPicker";
import { parsePriceToCents } from "@/lib/admin-catalog-form";
import { categoryDisplayName, type CategoryWithProductCount } from "@/lib/admin-categories";
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import type { AdminProductNewMessages } from "@/lib/i18n/messages/admin-product-new";
import { normalizeHex } from "@/lib/product-colors";
import { validateImageFile } from "@/lib/product-images";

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

interface ColorBlock {
  id: string;
  name: string;
  hex: string;
  price: string;
  compareAtPrice: string;
  stockBySize: Record<string, string | number>;
  files: File[];
  previewUrls: string[];
}

async function unifiedSubmitAction(
  prevState: CreateProductActionState,
  formData: FormData,
): Promise<CreateProductActionState> {
  const hasColors = formData.get("hasColors") === "yes";
  if (hasColors) {
    return await createProductWithColorsAction(prevState, formData);
  }
  return await createProductAction(prevState, formData);
}

export function NewProductForm({ t, locale, categories }: NewProductFormProps) {
  const [state, formAction, isPending] = useActionState<
    CreateProductActionState,
    FormData
  >(unifiedSubmitAction, null);

  const [clientError, setClientError] = useState<string | null>(null);

  // 1. Datos principales
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  // Pregunta: ¿Esta prenda viene en varios colores?
  const [hasColors, setHasColors] = useState<"no" | "yes">("no");

  // Precio único (modo sin colores)
  const [price, setPrice] = useState("");
  const [compareAtPrice, setCompareAtPrice] = useState("");

  // Tallas
  const [sizes, setSizes] = useState<SizeRow[]>([
    { id: "1", size: "S", quantity: 0 },
    { id: "2", size: "M", quantity: 0 },
    { id: "3", size: "L", quantity: 0 },
  ]);

  // Colores (modo con colores)
  const [colors, setColors] = useState<ColorBlock[]>([
    {
      id: "color-1",
      name: "",
      hex: "#000000",
      price: "",
      compareAtPrice: "",
      stockBySize: {},
      files: [],
      previewUrls: [],
    },
  ]);

  // Categorías seleccionadas
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);

  // Foto de portada (modo sin colores)
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState<string | null>(null);

  // Estado de publicación
  const [status, setStatus] = useState<"active" | "draft">("active");

  // -------------------------------------------------------------------------
  // Handlers de tallas
  // -------------------------------------------------------------------------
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

  // -------------------------------------------------------------------------
  // Handlers de colores
  // -------------------------------------------------------------------------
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

  // -------------------------------------------------------------------------
  // Handlers de foto de portada (modo sin colores)
  // -------------------------------------------------------------------------
  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      setCoverFileName(file.name);
      setCoverPreview(URL.createObjectURL(file));
    } else {
      setCoverFile(null);
      setCoverFileName(null);
      setCoverPreview(null);
    }
  };

  const handleRemoveCoverFile = () => {
    if (coverFileInputRef.current) {
      coverFileInputRef.current.value = "";
    }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview(null);
    setCoverFileName(null);
  };

  // -------------------------------------------------------------------------
  // Handlers de categorías
  // -------------------------------------------------------------------------
  const handleCategoryToggle = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId],
    );
  };

  // -------------------------------------------------------------------------
  // Submit y validaciones cliente
  // -------------------------------------------------------------------------
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    // Validación común: Nombre del producto
    if (!title.trim()) {
      setClientError(t.errors.nameRequired);
      return;
    }
    if (title.trim().length > 120) {
      setClientError(t.errors.nameTooLong);
      return;
    }

    // Validación común: Tallas
    if (sizes.length === 0) {
      setClientError(t.errors.atLeastOneSize);
      return;
    }
    const cleanSizeNames: string[] = [];
    const seenSizes = new Set<string>();
    for (const s of sizes) {
      const name = s.size.trim();
      if (!name) {
        setClientError(t.errors.sizeRequired);
        return;
      }
      const lower = name.toLowerCase();
      if (seenSizes.has(lower)) {
        setClientError(t.errors.duplicateSizes);
        return;
      }
      seenSizes.add(lower);
      cleanSizeNames.push(name);
    }

    const formData = new FormData();
    formData.set("hasColors", hasColors);
    formData.set("title", title.trim());
    formData.set("description", description.trim());
    formData.set("status", status);
    for (const catId of selectedCategoryIds) {
      formData.append("categoryIds", catId);
    }

    if (hasColors === "yes") {
      // Validaciones modo con colores
      if (colors.length === 0) {
        setClientError(t.errors.atLeastOneColor);
        return;
      }

      const seenColorNames = new Set<string>();
      const processedColors = [];

      for (let i = 0; i < colors.length; i++) {
        const c = colors[i];
        const colorName = c.name.trim();

        if (!colorName) {
          setClientError(t.errors.colorNameRequired);
          return;
        }

        const lowerColor = colorName.toLowerCase();
        if (seenColorNames.has(lowerColor)) {
          setClientError(t.errors.duplicateColors);
          return;
        }
        seenColorNames.add(lowerColor);

        const normHex = normalizeHex(c.hex);
        if (!normHex) {
          setClientError(t.errors.colorHexInvalid);
          return;
        }

        const priceCents = parsePriceToCents(c.price);
        if (priceCents === null || priceCents < 0) {
          setClientError(t.errors.colorPriceInvalid);
          return;
        }

        if (c.compareAtPrice.trim()) {
          const compCents = parsePriceToCents(c.compareAtPrice);
          if (compCents === null || compCents < 0) {
            setClientError(t.errors.colorCompareAtPriceInvalid);
            return;
          }
          if (compCents <= priceCents) {
            setClientError(t.errors.colorCompareAtPriceLower);
            return;
          }
        }

        // Al menos 1 foto obligatoria por color
        if (c.files.length === 0) {
          setClientError(t.errors.colorPhotoRequired);
          return;
        }

        // Validar cada foto con validateImageFile
        for (const file of c.files) {
          const errCode = validateImageFile({ type: file.type, size: file.size });
          if (errCode) {
            if (errCode === "SIZE_EXCEEDED") {
              setClientError(t.errors.imageSizeExceeded);
            } else if (errCode === "UNSUPPORTED_TYPE") {
              setClientError(t.errors.imageUnsupportedType);
            } else {
              setClientError(t.errors.colorPhotoInvalid);
            }
            return;
          }
        }

        const stockBySize: Record<string, number> = {};
        for (const sizeName of cleanSizeNames) {
          const val = c.stockBySize[sizeName];
          const qty = typeof val === "number" ? val : parseInt(String(val || "0"), 10);
          if (Number.isNaN(qty) || qty < 0 || qty > 9999) {
            setClientError(t.errors.colorQuantityInvalid);
            return;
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

        // Adjuntar archivos de fotos para este color
        for (const file of c.files) {
          formData.append(`color_${i}_photos`, file);
        }
      }

      formData.set("sizes", JSON.stringify(cleanSizeNames));
      formData.set("colors", JSON.stringify(processedColors));
    } else {
      // Validaciones modo sin colores
      const priceCents = parsePriceToCents(price);
      if (priceCents === null || priceCents < 0) {
        setClientError(t.errors.priceInvalid);
        return;
      }

      if (compareAtPrice.trim()) {
        const compCents = parsePriceToCents(compareAtPrice);
        if (compCents === null || compCents < 0) {
          setClientError(t.errors.compareAtPriceInvalid);
          return;
        }
        if (compCents <= priceCents) {
          setClientError(t.errors.compareAtPriceLower);
          return;
        }
      }

      const sizesData = sizes.map((s) => ({
        size: s.size.trim(),
        quantity: typeof s.quantity === "number" ? s.quantity : parseInt(String(s.quantity || "0"), 10) || 0,
      }));

      formData.set("price", price);
      formData.set("compareAtPrice", compareAtPrice);
      formData.set("sizes", JSON.stringify(sizesData));

      if (coverFile) {
        formData.set("coverImage", coverFile);
      }
    }

    startTransition(() => {
      formAction(formData);
    });
  };

  const displayedError = clientError || state?.error;

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Alerta de error general */}
      {displayedError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-xs"
        >
          <div className="font-semibold">{displayedError}</div>
        </div>
      )}

      {/* Alerta de advertencia (si las fotos fallaron o faltan pero el producto se creó) */}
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
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.fields.descriptionPlaceholder}
              className="w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>
        </div>
      </section>

      {/* Pregunta: ¿Esta prenda viene en varios colores? */}
      <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.hasColors.question}
          </h2>
          <p className="mt-1 text-xs text-muted">{t.hasColors.help}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <label
            className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
              hasColors === "no"
                ? "border-brand bg-brand/5 text-brand"
                : "border-line bg-white text-ink hover:bg-surface"
            }`}
          >
            <input
              type="radio"
              name="hasColorsChoice"
              value="no"
              checked={hasColors === "no"}
              onChange={() => setHasColors("no")}
              className="sr-only"
            />
            <span>{t.hasColors.no}</span>
          </label>

          <label
            className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
              hasColors === "yes"
                ? "border-brand bg-brand/5 text-brand"
                : "border-line bg-white text-ink hover:bg-surface"
            }`}
          >
            <input
              type="radio"
              name="hasColorsChoice"
              value="yes"
              checked={hasColors === "yes"}
              onChange={() => setHasColors("yes")}
              className="sr-only"
            />
            <span>{t.hasColors.yes}</span>
          </label>
        </div>
      </section>

      {/* MODALIDAD SIN COLORES (Flujo original intacto) */}
      {hasColors === "no" && (
        <>
          {/* Precio */}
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
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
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
                    value={compareAtPrice}
                    onChange={(e) => setCompareAtPrice(e.target.value)}
                    placeholder={t.fields.compareAtPricePlaceholder}
                    className="w-full min-h-[44px] rounded-md border border-line bg-white pl-8 pr-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand font-mono"
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  {t.fields.compareAtPriceHelp}
                </p>
              </div>
            </div>
          </section>

          {/* Tallas con unidades */}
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
                    <label htmlFor={`size-name-${item.id}`} className="sr-only">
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
                    <label htmlFor={`size-qty-${item.id}`} className="sr-only">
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

          {/* Foto de Portada (Opcional, 1 archivo) */}
          <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t.sections.image}
              </h2>
              <p className="mt-1 text-xs text-muted">{t.image.help}</p>
            </div>

            <input
              ref={coverFileInputRef}
              type="file"
              id="coverImage"
              name="coverImage"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverFileChange}
              className="sr-only"
            />

            {coverPreview ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-lg border border-line bg-surface/30 p-4">
                <div className="relative h-24 w-24 overflow-hidden rounded-md border border-line bg-white shadow-xs shrink-0">
                  <Image
                    src={coverPreview}
                    alt={coverFileName ?? "Cover preview"}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-medium text-ink truncate">
                    {coverFileName}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface transition-colors cursor-pointer"
                    >
                      {t.image.changeButton}
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveCoverFile}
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
                  onClick={() => coverFileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-dashed border-line bg-surface/20 px-5 py-3 text-xs font-semibold text-ink hover:border-brand hover:bg-surface transition-colors cursor-pointer gap-2"
                >
                  <span>📷</span>
                  <span>{t.image.uploadButton}</span>
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {/* MODALIDAD CON COLORES */}
      {hasColors === "yes" && (
        <>
          {/* Lista de tallas (solo nombres) */}
          <section className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {t.sections.sizes}
                </h2>
                <p className="mt-1 text-xs text-muted">{t.sizes.helpNoStock}</p>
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
              {sizes.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-md border border-line bg-surface/30 p-2 sm:p-3"
                >
                  <div className="flex-1">
                    <label htmlFor={`size-name-${item.id}`} className="sr-only">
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

          {/* Bloques de color */}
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
                    <label className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5">
                      {t.fields.priceLabel} <span className="text-red-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
                          $
                        </span>
                        <input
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
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
                          $
                        </span>
                        <input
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
        </>
      )}

      {/* Categorías */}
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
              const isChecked = selectedCategoryIds.includes(cat.id);
              return (
                <label
                  key={cat.id}
                  className="flex min-h-[44px] items-center gap-3 rounded-md border border-line bg-surface/30 px-3 py-2 text-xs font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
                >
                  <input
                    type="checkbox"
                    name="categoryIds"
                    value={cat.id}
                    checked={isChecked}
                    onChange={() => handleCategoryToggle(cat.id)}
                    className="h-4 w-4 rounded border-line text-brand focus:ring-brand accent-[#502F1D]"
                  />
                  <span>{displayName}</span>
                </label>
              );
            })}
          </div>
        )}
      </section>

      {/* Estado de Publicación */}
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

      {/* Botones de acción final */}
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
