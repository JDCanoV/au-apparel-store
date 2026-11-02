"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import Image from "next/image";

import {
  deleteProductImageAction,
  moveProductImageAction,
  uploadProductImageAction,
  type AdminProductImageActionState,
} from "@/actions/admin-product-images";
import { publicImageUrl } from "@/lib/product-images";

export interface ProductImageData {
  id: string;
  productId: string;
  storagePath: string;
  altText: string | null;
  position: number;
}

interface ProductImagesProps {
  productId: string;
  images: ProductImageData[];
}

export function ProductImages({ productId, images }: ProductImagesProps) {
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
    if (
      !window.confirm(
        "¿Estás seguro de que deseas eliminar esta foto? Esta acción no se puede deshacer.",
      )
    ) {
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

  return (
    <div className="space-y-6 rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-1 border-b border-neutral-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">
            Fotos del producto
          </h2>
          <p className="text-xs text-neutral-600">
            Subí imágenes para la galería. La primera foto (menor posición) se
            mostrará en la tienda como portada.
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

      {/* Grilla de imágenes en orden */}
      {images.length === 0 ? (
        <div className="rounded-md border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
          Este producto aún no tiene fotos cargadas. Subí la primera foto con el
          formulario a continuación.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {images.map((img, index) => {
            const isFirst = index === 0;
            const isLast = index === images.length - 1;

            return (
              <div
                key={img.id}
                className="flex flex-col overflow-hidden rounded-md border border-neutral-200 bg-white shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="relative aspect-square w-full bg-neutral-100 overflow-hidden">
                  <Image
                    src={publicImageUrl(img.storagePath)}
                    alt={img.altText || `Foto ${index + 1}`}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                    className="object-cover"
                  />
                  {isFirst && (
                    <span className="absolute top-2 left-2 rounded bg-neutral-900/90 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase shadow-xs">
                      Portada
                    </span>
                  )}
                  <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-mono text-white">
                    #{index + 1}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between border-t border-neutral-100 p-2.5">
                  <p
                    className="truncate text-xs text-neutral-600"
                    title={img.altText || "Sin texto alternativo"}
                  >
                    {img.altText ? (
                      img.altText
                    ) : (
                      <span className="italic text-neutral-400">
                        Sin alt text
                      </span>
                    )}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between border-t border-neutral-100 pt-2 text-xs">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Subir posición"
                        disabled={isFirst || isTransitionPending}
                        onClick={() => handleMove(img.id, "up")}
                        className="rounded border border-neutral-300 bg-white px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        &uarr; Subir
                      </button>
                      <button
                        type="button"
                        title="Bajar posición"
                        disabled={isLast || isTransitionPending}
                        onClick={() => handleMove(img.id, "down")}
                        className="rounded border border-neutral-300 bg-white px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        &darr; Bajar
                      </button>
                    </div>

                    <button
                      type="button"
                      title="Eliminar foto"
                      disabled={isTransitionPending}
                      onClick={() => handleDelete(img.id)}
                      className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      Eliminar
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
        className="space-y-4 rounded-md border border-neutral-200 bg-neutral-50 p-4"
      >
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-700">
          Agregar nueva foto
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="image-file-input"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Archivo de imagen * (JPEG, PNG, WebP — máx. 5 MB)
            </label>
            <input
              id="image-file-input"
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900 shadow-xs file:mr-3 file:rounded file:border-0 file:bg-neutral-900 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-neutral-800 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="image-alt-input"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Texto alternativo (alt, opcional — máx. 160 caracteres)
            </label>
            <input
              id="image-alt-input"
              name="alt_text"
              type="text"
              maxLength={160}
              placeholder="Ej: Remera negra vista frontal"
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center justify-center rounded-md bg-neutral-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50"
          >
            {isPending ? "Subiendo foto..." : "Subir foto"}
          </button>
        </div>
      </form>
    </div>
  );
}
