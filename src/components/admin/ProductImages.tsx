"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import Image from "next/image";

import {
  deleteProductImageAction,
  moveProductImageAction,
  uploadProductImageAction,
  type AdminProductImageActionState,
} from "@/actions/admin-product-images";
import { setImageColorAction } from "@/actions/admin-product-colors";
import type { AdminCatalogMessages } from "@/lib/i18n/messages/admin-catalog";
import { publicImageUrl } from "@/lib/product-image-utils";

export interface ProductImageData {
  id: string;
  productId: string;
  storagePath: string;
  altText: string | null;
  position: number;
  colorValueId?: string | null;
}

interface ProductImagesProps {
  productId: string;
  images: ProductImageData[];
  colors?: Array<{ id: string; name: string; hex: string | null }>;
  t: AdminCatalogMessages;
}

export function ProductImages({ productId, images, colors, t }: ProductImagesProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isTransitionPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  const [state, formAction, isPending] = useActionState<
    AdminProductImageActionState,
    FormData
  >(async (prevState, formData) => {
    setActionError(null);
    const result = await uploadProductImageAction(prevState, formData);
    if (result?.success && formRef.current) {
      formRef.current.reset();
    }
    return result;
  }, null);

  const handleMove = (imageId: string, direction: "up" | "down") => {
    setActionError(null);
    startTransition(async () => {
      const res = await moveProductImageAction(imageId, direction);
      if (res?.error) {
        setActionError(res.error);
      }
    });
  };

  const handleDelete = (imageId: string) => {
    if (!window.confirm(t.productImages.deleteConfirm)) {
      return;
    }
    setActionError(null);
    startTransition(async () => {
      const res = await deleteProductImageAction(imageId);
      if (res?.error) {
        setActionError(res.error);
      }
    });
  };

  const handleColorChange = (imageId: string, val: string) => {
    setActionError(null);
    startTransition(async () => {
      const res = await setImageColorAction({
        productId,
        imageId,
        colorValueId: val === "" ? null : val,
      });
      if (res?.error) {
        setActionError(res.error);
      }
    });
  };

  return (
    <div className="space-y-6 rounded-lg border border-line bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-1 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.productImages.title}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {t.productImages.description}
          </p>
        </div>
      </div>

      {actionError && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {actionError}
        </div>
      )}

      {/* Grilla de imágenes en orden (2 columnas en móvil) */}
      {images.length === 0 ? (
        <div className="rounded-md border border-dashed border-line p-8 text-center text-sm text-muted">
          {t.productImages.empty}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {images.map((img, index) => {
            const isFirst = index === 0;
            const isLast = index === images.length - 1;

            return (
              <div
                key={img.id}
                className="flex flex-col overflow-hidden rounded-md border border-line bg-white shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="relative aspect-square w-full bg-surface overflow-hidden">
                  <Image
                    src={publicImageUrl(img.storagePath)}
                    alt={img.altText || `${t.productImages.title} #${index + 1}`}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                    className="object-cover"
                  />
                  {isFirst && (
                    <span className="absolute top-2 left-2 rounded bg-brand px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase shadow-xs">
                      {t.productImages.coverBadge}
                    </span>
                  )}
                  <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-mono text-white">
                    #{index + 1}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between border-t border-line p-2.5">
                  <p
                    className="truncate text-xs text-muted"
                    title={img.altText || t.productImages.noAltText}
                  >
                    {img.altText ? (
                      img.altText
                    ) : (
                      <span className="italic text-muted/60">
                        {t.productImages.noAltText}
                      </span>
                    )}
                  </p>

                  {colors && colors.length > 0 && (
                    <div className="mt-2 border-t border-line pt-2">
                      <label
                        htmlFor={`image-color-select-${img.id}`}
                        className="block text-2xs font-semibold uppercase tracking-wider text-muted mb-1"
                      >
                        {t.productImages.colorSelectorLabel}
                      </label>
                      <select
                        id={`image-color-select-${img.id}`}
                        defaultValue={img.colorValueId ?? ""}
                        disabled={isTransitionPending}
                        onChange={(e) => handleColorChange(img.id, e.target.value)}
                        className="w-full min-h-[36px] rounded border border-line bg-white px-2 py-1 text-xs text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        <option value="">{t.productImages.noColor}</option>
                        {colors.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-xs">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title={t.productImages.moveUpTitle}
                        aria-label={t.productImages.moveUpTitle}
                        disabled={isFirst || isTransitionPending}
                        onClick={() => handleMove(img.id, "up")}
                        className="inline-flex min-h-[36px] items-center justify-center rounded border border-line bg-white px-2 py-1 text-xs font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                      >
                        {t.productImages.moveUp}
                      </button>
                      <button
                        type="button"
                        title={t.productImages.moveDownTitle}
                        aria-label={t.productImages.moveDownTitle}
                        disabled={isLast || isTransitionPending}
                        onClick={() => handleMove(img.id, "down")}
                        className="inline-flex min-h-[36px] items-center justify-center rounded border border-line bg-white px-2 py-1 text-xs font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                      >
                        {t.productImages.moveDown}
                      </button>
                    </div>

                    <button
                      type="button"
                      title={t.productImages.deleteTitle}
                      aria-label={t.productImages.deleteTitle}
                      disabled={isTransitionPending}
                      onClick={() => handleDelete(img.id)}
                      className="inline-flex min-h-[36px] items-center justify-center rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                    >
                      {t.productImages.delete}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulario de subida */}
      <form
        ref={formRef}
        action={formAction}
        className="space-y-4 rounded-md border border-line bg-surface/40 p-4"
      >
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {t.productImages.formTitle}
        </h3>

        {state?.error && (
          <div
            className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            role="alert"
          >
            {state.error}
          </div>
        )}

        <input type="hidden" name="productId" value={productId} />

        <div className="space-y-3">
          <div>
            <label
              htmlFor="image-file-input"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.productImages.fileLabel}
            </label>
            <input
              id="image-file-input"
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-xs text-ink shadow-xs file:mr-3 file:rounded file:border-0 file:bg-brand file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-brand-hover disabled:opacity-50"
            />
          </div>

          {colors && colors.length > 0 && (
            <div>
              <label
                htmlFor="upload-color-select"
                className="block text-xs font-medium uppercase tracking-wider text-muted"
              >
                {t.productImages.colorSelectorLabel}
              </label>
              <select
                id="upload-color-select"
                name="colorValueId"
                disabled={isPending}
                defaultValue=""
                className="mt-1 block min-h-[44px] w-full max-w-xs rounded-md border border-line bg-white px-3 py-2 text-xs text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50 cursor-pointer"
              >
                <option value="">{t.productImages.noColor}</option>
                {colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <details className="group text-xs">
            <summary className="cursor-pointer font-medium text-muted hover:text-ink">
              {t.productImages.altToggle}
            </summary>
            <div className="mt-2 max-w-md">
              <input
                id="image-alt-input"
                name="alt_text"
                type="text"
                maxLength={160}
                placeholder={t.productImages.altPlaceholder}
                disabled={isPending}
                className="block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
              />
            </div>
          </details>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
          >
            {isPending
              ? t.productImages.submittingButton
              : t.productImages.submitButton}
          </button>
        </div>
      </form>
    </div>
  );
}
