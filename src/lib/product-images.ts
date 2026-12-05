import { randomUUID } from "node:crypto";

import {
  ALLOWED_IMAGE_TYPES,
  type AllowedImageMimeType,
  MAX_IMAGE_SIZE_BYTES,
  type ImageFileInput,
  type ImageFileErrorCode,
  validateImageFile,
  getExtensionFromMime,
  publicImageUrl,
} from "./product-image-utils";

export {
  ALLOWED_IMAGE_TYPES,
  type AllowedImageMimeType,
  MAX_IMAGE_SIZE_BYTES,
  type ImageFileInput,
  type ImageFileErrorCode,
  validateImageFile,
  getExtensionFromMime,
  publicImageUrl,
};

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
