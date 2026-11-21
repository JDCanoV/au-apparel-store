import { eq } from "drizzle-orm";

import { CatalogError, setProductStatus, type AdminCatalogDb, type AdminCatalogTx } from "./admin-catalog";
import { productImages } from "./db/schema";
import type * as schema from "./db/schema";
import {
  createProductWithColors,
  missingColorImages,
  type ColorInput,
  type ProductColorsDbOrTx,
} from "./product-colors";

export interface SimulatedColorImage {
  colorName: string;
  storagePath: string;
  altText?: string | null;
  position?: number;
}

export interface CreateFullProductWithColorsParams {
  title: string;
  description?: string | null;
  categoryIds?: string[];
  status?: "draft" | "active";
  adminId: string;
  sizes: string[];
  colors: ColorInput[];
  images?: SimulatedColorImage[];
}

export interface CreateFullProductWithColorsResult {
  product: schema.Product;
  colorValueIds: Record<string, string>;
  missingColors: string[];
  warning?: string | null;
}

/**
 * Función de dominio para la creación completa de un producto con colores.
 * No depende de FormData ni de Supabase Storage (permite inyectar imágenes ya existentes o simuladas).
 */
export async function createFullProductWithColorsDomain(
  db: AdminCatalogDb,
  {
    title,
    description,
    categoryIds = [],
    status = "active",
    adminId,
    sizes,
    colors,
    images = [],
  }: CreateFullProductWithColorsParams,
): Promise<CreateFullProductWithColorsResult> {
  // 1. Crear el producto y sus variantes con colores en estado borrador
  const { product, colorValueIds } = await createProductWithColors(db, {
    title,
    description,
    categoryIds,
    status: "draft",
    adminId,
    sizes,
    colors,
  });

  // 2. Insertar las imágenes vinculadas a cada color si se proporcionaron
  if (images.length > 0) {
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      const colorValueId = colorValueIds[img.colorName];
      if (colorValueId) {
        await db.insert(productImages).values({
          product_id: product.id,
          storage_path: img.storagePath,
          alt_text: img.altText ?? product.title,
          position: img.position ?? i,
          color_value_id: colorValueId,
        });
      }
    }
  }

  // 3. Comprobar qué colores quedaron sin fotos
  const missingColors = await missingColorImages(db, product.id);

  // 4. Si el admin solicitó publicar ahora ('active')
  if (status === "active") {
    if (missingColors.length > 0) {
      // El producto debe permanecer en borrador si faltan imágenes
      return {
        product,
        colorValueIds,
        missingColors,
        warning: "MISSING_COLOR_IMAGES",
      };
    }

    // Si todos los colores tienen fotos, activar el producto
    const updatedProduct = await setProductStatus(db, {
      productId: product.id,
      status: "active",
    });

    return {
      product: updatedProduct,
      colorValueIds,
      missingColors: [],
    };
  }

  // Si se solicitó borrador explícito
  return {
    product,
    colorValueIds,
    missingColors,
  };
}
