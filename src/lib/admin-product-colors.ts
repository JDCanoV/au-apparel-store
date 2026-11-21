import { CatalogError, setProductStatus, type AdminCatalogDb } from "./admin-catalog";
import { productImages } from "./db/schema";
import type * as schema from "./db/schema";
import {
  createProductWithColors,
  missingColorImages,
  type ColorInput,
} from "./product-colors";

export interface UploadedColorImage {
  colorName: string;
  storagePath: string;
  position?: number;
  altText?: string | null;
}

export type UploadImagesCallback = (
  productId: string,
  colorValueIds: Record<string, string>,
) => Promise<UploadedColorImage[]>;

export interface CreateFullProductWithColorsParams {
  title: string;
  description?: string | null;
  categoryIds?: string[];
  status?: "draft" | "active";
  adminId: string;
  sizes: string[];
  colors: ColorInput[];
  uploadImages?: UploadImagesCallback;
}

export interface CreateFullProductWithColorsResult {
  product: schema.Product;
  colorValueIds: Record<string, string>;
  missingColors: string[];
  warning?: string | null;
}

/**
 * Función de dominio para la creación completa de un producto con colores.
 * La action implementa uploadImages subiendo a Storage, y los tests devolviendo rutas simuladas.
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
    uploadImages,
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

  // 2. Si se proporcionó callback de subida, ejecutarlo e insertar las imágenes que sí subieron
  if (uploadImages) {
    const uploadedImages = await uploadImages(product.id, colorValueIds);
    for (let i = 0; i < uploadedImages.length; i++) {
      const img = uploadedImages[i];
      const colorValueId = colorValueIds[img.colorName];
      if (colorValueId) {
        await db.insert(productImages).values({
          product_id: product.id,
          storage_path: img.storagePath,
          alt_text: img.altText ?? `${product.title} - ${img.colorName}`,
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
