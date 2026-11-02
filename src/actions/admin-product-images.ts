"use server";

import { revalidatePath } from "next/cache";
import { eq, max } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { productImages } from "@/lib/db/schema";
import { buildImagePath, validateImageFile } from "@/lib/product-images";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type AdminProductImageActionState = {
  error?: string | null;
  success?: boolean;
} | null;

const uploadProductImageSchema = z.object({
  productId: z.string().uuid("ID de producto inválido"),
  alt_text: z
    .string()
    .trim()
    .max(160, "El texto alternativo no puede superar 160 caracteres")
    .optional()
    .or(z.literal(""))
    .transform((val) => val || undefined),
});

const deleteProductImageSchema = z.object({
  imageId: z.string().uuid("ID de imagen inválido"),
});

const moveProductImageSchema = z.object({
  imageId: z.string().uuid("ID de imagen inválido"),
  direction: z.enum(["up", "down"], {
    message: "Dirección inválida (debe ser up o down)",
  }),
});

/**
 * Valida los primeros bytes del archivo para asegurar que sea realmente una imagen JPEG, PNG o WebP
 * y no un archivo de texto o binario renombrado.
 */
async function validateImageContent(file: File): Promise<string | null> {
  const buffer = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length < 4) {
    return "El archivo no contiene datos de imagen válidos.";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  // JPEG: FF D8 FF
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;

  // WebP: RIFF....WEBP
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (!isPng && !isJpeg && !isWebp) {
    return "El contenido del archivo no coincide con una imagen válida (JPEG, PNG o WebP).";
  }

  return null;
}

/**
 * Server action para subir una nueva imagen de producto.
 */
export async function uploadProductImageAction(
  prevStateOrFormData: AdminProductImageActionState | FormData,
  maybeFormData?: FormData,
): Promise<AdminProductImageActionState> {
  await requireAdmin();

  const formData =
    maybeFormData instanceof FormData
      ? maybeFormData
      : (prevStateOrFormData as FormData);

  const rawEntries = Object.fromEntries(formData.entries());
  const parsed = uploadProductImageSchema.safeParse(rawEntries);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  const rawFile = formData.get("file");
  if (!rawFile || !(rawFile instanceof File) || rawFile.size === 0) {
    return {
      error: "Debes seleccionar un archivo de imagen.",
    };
  }

  const mimeError = validateImageFile({
    type: rawFile.type,
    size: rawFile.size,
  });
  if (mimeError) {
    return { error: mimeError };
  }

  const contentError = await validateImageContent(rawFile);
  if (contentError) {
    return { error: contentError };
  }

  const storagePath = buildImagePath(parsed.data.productId, rawFile.type);
  const supabaseAdmin = getSupabaseAdmin();

  const { error: uploadError } = await supabaseAdmin.storage
    .from("product-images")
    .upload(storagePath, rawFile, {
      contentType: rawFile.type,
      upsert: false,
    });

  if (uploadError) {
    console.error("Storage upload error:", uploadError);
    return {
      error: "No se pudo subir la imagen al almacenamiento. Intenta de nuevo.",
    };
  }

  const db = getDb();

  try {
    const [maxRecord] = await db
      .select({ maxPos: max(productImages.position) })
      .from(productImages)
      .where(eq(productImages.product_id, parsed.data.productId));

    const nextPosition =
      maxRecord?.maxPos !== null && maxRecord?.maxPos !== undefined
        ? maxRecord.maxPos + 1
        : 0;

    await db.insert(productImages).values({
      product_id: parsed.data.productId,
      storage_path: storagePath,
      alt_text: parsed.data.alt_text ?? null,
      position: nextPosition,
    });
  } catch (dbError) {
    console.error(
      "Database insert error, deleting orphaned storage object:",
      dbError,
    );
    await supabaseAdmin.storage.from("product-images").remove([storagePath]);
    return {
      error: "No se pudo guardar la imagen en la base de datos.",
    };
  }

  revalidatePath(`/admin/products/${parsed.data.productId}`);
  revalidatePath("/shop");

  return { success: true };
}

/**
 * Server action para eliminar una imagen de producto y su archivo en Storage.
 */
export async function deleteProductImageAction(
  input: string | FormData,
): Promise<AdminProductImageActionState> {
  await requireAdmin();

  const rawId = typeof input === "string" ? input : input.get("imageId");
  const parsed = deleteProductImageSchema.safeParse({ imageId: rawId });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "ID de imagen inválido",
    };
  }

  const db = getDb();

  try {
    const [image] = await db
      .select()
      .from(productImages)
      .where(eq(productImages.id, parsed.data.imageId))
      .limit(1);

    if (!image) {
      return { error: "Imagen no encontrada." };
    }

    // Borrar de la base de datos
    await db
      .delete(productImages)
      .where(eq(productImages.id, parsed.data.imageId));

    // Borrar de Supabase Storage
    const supabaseAdmin = getSupabaseAdmin();
    const { error: storageError } = await supabaseAdmin.storage
      .from("product-images")
      .remove([image.storage_path]);

    if (storageError) {
      console.error("Storage delete error:", storageError);
    }

    revalidatePath(`/admin/products/${image.product_id}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    console.error("Error al eliminar imagen de producto:", err);
    return {
      error: "No se pudo eliminar la imagen. Intenta de nuevo.",
    };
  }
}

/**
 * Server action para mover la posición de una imagen hacia arriba o hacia abajo.
 */
export async function moveProductImageAction(
  imageIdOrFormData: string | FormData,
  directionParam?: "up" | "down",
): Promise<AdminProductImageActionState> {
  await requireAdmin();

  const raw =
    typeof imageIdOrFormData === "string"
      ? { imageId: imageIdOrFormData, direction: directionParam }
      : {
          imageId: imageIdOrFormData.get("imageId"),
          direction: imageIdOrFormData.get("direction"),
        };

  const parsed = moveProductImageSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Parámetros de reordenamiento inválidos",
    };
  }

  const db = getDb();

  try {
    const [currentImage] = await db
      .select()
      .from(productImages)
      .where(eq(productImages.id, parsed.data.imageId))
      .limit(1);

    if (!currentImage) {
      return { error: "Imagen no encontrada." };
    }

    const allImages = await db
      .select()
      .from(productImages)
      .where(eq(productImages.product_id, currentImage.product_id))
      .orderBy(productImages.position, productImages.created_at);

    const currentIndex = allImages.findIndex(
      (img) => img.id === currentImage.id,
    );
    if (currentIndex === -1) {
      return { error: "Imagen no encontrada en el catálogo." };
    }

    const targetIndex =
      parsed.data.direction === "up" ? currentIndex - 1 : currentIndex + 1;

    // Si ya está en el límite superior o inferior, no se realiza ninguna acción
    if (targetIndex < 0 || targetIndex >= allImages.length) {
      return { success: true };
    }

    // Intercambiar en el array en memoria
    const temp = allImages[currentIndex];
    allImages[currentIndex] = allImages[targetIndex];
    allImages[targetIndex] = temp;

    // Actualizar todas las posiciones normalizadas
    await db.transaction(async (tx) => {
      for (let i = 0; i < allImages.length; i++) {
        await tx
          .update(productImages)
          .set({ position: i })
          .where(eq(productImages.id, allImages[i].id));
      }
    });

    revalidatePath(`/admin/products/${currentImage.product_id}`);
    revalidatePath("/shop");

    return { success: true };
  } catch (err: unknown) {
    console.error("Error al reordenar imagen de producto:", err);
    return {
      error: "No se pudo reordenar la imagen. Intenta de nuevo.",
    };
  }
}
