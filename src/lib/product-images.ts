import { randomUUID } from "node:crypto";

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ImageFileInput {
  type: string;
  size: number;
}

export type ImageFileErrorCode =
  | "EMPTY_FILE"
  | "UNSUPPORTED_TYPE"
  | "SIZE_EXCEEDED";

/**
 * Valida el tipo MIME y el tamaño de un archivo de imagen devolviendo un código de error o null.
 */
export function validateImageFile(file: ImageFileInput): ImageFileErrorCode | null {
  if (file.size <= 0) {
    return "EMPTY_FILE";
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type as AllowedImageMimeType)) {
    return "UNSUPPORTED_TYPE";
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return "SIZE_EXCEEDED";
  }

  return null;
}

/**
 * Mapea un tipo MIME a su extensión segura de archivo.
 */
export function getExtensionFromMime(mime: string): string {
  switch (mime.toLowerCase()) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      throw new Error(`Tipo MIME no soportado: ${mime}`);
  }
}

/**
 * Genera una ruta única para Supabase Storage: ${productId}/${uuid}.${ext}
 */
export function buildImagePath(
  productId: string,
  mime: string,
  uuidOrGenerator?: string | (() => string),
): string {
  const ext = getExtensionFromMime(mime);
  const id =
    typeof uuidOrGenerator === "string"
      ? uuidOrGenerator
      : typeof uuidOrGenerator === "function"
        ? uuidOrGenerator()
        : randomUUID();
  return `${productId}/${id}.${ext}`;
}

/**
 * Construye la URL pública para una imagen almacenada en el bucket 'product-images'.
 */
export function publicImageUrl(
  storagePath: string,
  baseUrl: string = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPath = storagePath.replace(/^\/+/, "");
  return `${cleanBase}/storage/v1/object/public/product-images/${cleanPath}`;
}
