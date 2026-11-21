import { and, eq, ne, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { inventory, products, variants } from "./db/schema";
import type * as schema from "./db/schema";
import { missingColorImages } from "./product-colors";

export type AdminCatalogDb = PostgresJsDatabase<typeof schema>;
export type AdminCatalogTx = Parameters<Parameters<AdminCatalogDb["transaction"]>[0]>[0];

/**
 * Domain error for catalog operations in the admin panel.
 */
export type KnownCatalogErrorCode =
  | "TITLE_REQUIRED"
  | "SLUG_INVALID"
  | "STATUS_INVALID"
  | "SLUG_CONFLICT"
  | "PRODUCT_NOT_FOUND"
  | "TITLE_EMPTY"
  | "SKU_REQUIRED"
  | "VARIANT_TITLE_REQUIRED"
  | "PRICE_INVALID"
  | "COMPARE_AT_PRICE_INVALID"
  | "COMPARE_AT_PRICE_LOWER"
  | "SKU_CONFLICT"
  | "VARIANT_NOT_FOUND"
  | "STOCK_DELTA_ZERO"
  | "ADMIN_ID_REQUIRED"
  | "VARIANT_ID_REQUIRED"
  | "STOCK_ADJUSTMENT_INVALID"
  | "STOCK_LESS_THAN_RESERVED";

export type CatalogErrorCode =
  | KnownCatalogErrorCode
  | "EXISTING_COLOR_REQUIRED"
  | "COLOR_IMAGE_REQUIRED"
  | "COLOR_REQUIRED"
  | "COLOR_NAME_REQUIRED"
  | "COLOR_NAME_CONFLICT"
  | "COLOR_HEX_INVALID"
  | "SIZE_REQUIRED"
  | "SIZE_NAME_REQUIRED"
  | "SIZE_NAME_CONFLICT"
  | "COLOR_NOT_FOUND"
  | "IMAGE_NOT_FOUND"
  | "IMAGE_COLOR_MISMATCH";

export class CatalogError<T extends CatalogErrorCode = KnownCatalogErrorCode> extends Error {
  constructor(
    message: string,
    readonly code: T,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "CatalogError";
  }
}

// Drizzle wraps Postgres errors (DrizzleQueryError): the code and RAISE text live in `cause`.
export function pgError(err: unknown): { code?: string; message: string } {
  const cause = err instanceof Error ? err.cause : undefined;
  const source = cause && typeof cause === "object" ? cause : err;
  const code = source && typeof source === "object" && "code" in source ? String(source.code) : undefined;
  const message = source instanceof Error ? source.message : String(source);
  return { code, message };
}

/**
 * Pure function that generates a URL-friendly slug from text.
 * Converts to lowercase, strips accents/diacritics, and replaces non-alphanumeric chars with hyphens.
 */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface CreateProductParams {
  title: string;
  slug?: string | null;
  description?: string | null;
  status?: "draft" | "active" | "archived";
}

export async function createProduct(
  db: AdminCatalogDb,
  { title, slug, description, status = "draft" }: CreateProductParams,
): Promise<schema.Product> {
  const cleanTitle = title?.trim();
  if (!cleanTitle) throw new CatalogError("El título del producto es obligatorio", "TITLE_REQUIRED");

  const cleanSlug = slug?.trim() ? slugify(slug) : slugify(cleanTitle);
  if (!cleanSlug) throw new CatalogError("El slug del producto no es válido", "SLUG_INVALID");
  if (!["draft", "active", "archived"].includes(status)) {
    throw new CatalogError("Estado de producto inválido", "STATUS_INVALID");
  }

  return await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, cleanSlug))
      .limit(1);

    if (existing.length > 0) {
      throw new CatalogError(`Ya existe un producto con el slug "${cleanSlug}"`, "SLUG_CONFLICT");
    }

    try {
      const [product] = await tx
        .insert(products)
        .values({
          title: cleanTitle,
          slug: cleanSlug,
          description: description?.trim() || null,
          status,
          published_at: status === "active" ? new Date() : null,
        })
        .returning();
      return product;
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).code === "23505") {
        throw new CatalogError(`Ya existe un producto con el slug "${cleanSlug}"`, "SLUG_CONFLICT", { cause: err });
      }
      throw err;
    }
  });
}

export interface UpdateProductParams {
  productId: string;
  title?: string;
  slug?: string | null;
  description?: string | null;
}

export async function updateProduct(
  db: AdminCatalogDb,
  { productId, title, slug, description }: UpdateProductParams,
): Promise<schema.Product> {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!existing) throw new CatalogError("Producto no encontrado", "PRODUCT_NOT_FOUND");
    if (title !== undefined && !title.trim()) {
      throw new CatalogError("El título no puede estar vacío", "TITLE_EMPTY");
    }

    let nextSlug: string | undefined;
    if (slug !== undefined && slug !== null) {
      const cleanSlug = slugify(slug);
      if (!cleanSlug) throw new CatalogError("El slug provisto no es válido", "SLUG_INVALID");

      if (cleanSlug !== existing.slug) {
        const conflict = await tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.slug, cleanSlug), ne(products.id, productId)))
          .limit(1);

        if (conflict.length > 0) {
          throw new CatalogError(`Ya existe un producto con el slug "${cleanSlug}"`, "SLUG_CONFLICT");
        }
      }
      nextSlug = cleanSlug;
    }

    try {
      const [updated] = await tx
        .update(products)
        .set({
          updated_at: sql`now()`,
          ...(title !== undefined ? { title: title.trim() } : {}),
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(description !== undefined ? { description: description ? description.trim() : null } : {}),
        })
        .where(eq(products.id, productId))
        .returning();
      return updated;
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).code === "23505") {
        throw new CatalogError("Ya existe un producto con ese slug", "SLUG_CONFLICT", { cause: err });
      }
      throw err;
    }
  });
}

export interface SetProductStatusParams {
  productId: string;
  status: "draft" | "active" | "archived";
}

export async function setProductStatus(
  db: AdminCatalogDb,
  { productId, status }: SetProductStatusParams,
): Promise<schema.Product> {
  if (!["draft", "active", "archived"].includes(status)) {
    throw new CatalogError("Estado de producto inválido", "STATUS_INVALID");
  }

  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!existing) throw new CatalogError("Producto no encontrado", "PRODUCT_NOT_FOUND");

    if (status === "active") {
      const missing = await missingColorImages(tx, productId);
      if (missing.length > 0) {
        throw new CatalogError(
          `Los siguientes colores no tienen fotos obligatorias: ${missing.join(", ")}`,
          "COLOR_IMAGE_REQUIRED",
        );
      }
    }

    const [updated] = await tx
      .update(products)
      .set({
        status,
        updated_at: sql`now()`,
        ...(status === "active" && existing.published_at === null ? { published_at: sql`now()` } : {}),
      })
      .where(eq(products.id, productId))
      .returning();

    return updated;
  });
}

export function buildVariantBaseSku(productSlug: string, title: string): string {
  const cleanBase = productSlug.replace(/-/g, "").toUpperCase().slice(0, 20) || "PROD";
  const cleanTalla = title.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `${cleanBase}-${cleanTalla || "VAR"}`;
}

export async function generateVariantSku(
  tx: AdminCatalogTx,
  {
    productSlug,
    title,
    usedSkus,
  }: {
    productSlug: string;
    title: string;
    usedSkus?: Set<string>;
  },
): Promise<string> {
  const baseSku = buildVariantBaseSku(productSlug, title);

  const existing = await tx
    .select({ sku: variants.sku })
    .from(variants)
    .where(sql`${variants.sku} = ${baseSku} or ${variants.sku} like ${baseSku + '-%'}`);

  const existingSkus = new Set(existing.map((e) => e.sku));
  if (usedSkus) {
    for (const s of usedSkus) {
      existingSkus.add(s);
    }
  }

  let finalSku: string;
  if (!existingSkus.has(baseSku)) {
    finalSku = baseSku;
  } else {
    let counter = 2;
    while (existingSkus.has(`${baseSku}-${counter}`)) {
      counter++;
    }
    finalSku = `${baseSku}-${counter}`;
  }

  if (usedSkus) {
    usedSkus.add(finalSku);
  }

  return finalSku;
}

export interface UpsertVariantParams {
  productId: string;
  variantId?: string;
  sku?: string | null;
  title: string;
  priceCents: number;
  compareAtPriceCents?: number | null;
  initialStock?: number | null;
  adminId?: string | null;
}

export async function upsertVariant(
  db: AdminCatalogDb,
  {
    productId,
    variantId,
    sku,
    title,
    priceCents,
    compareAtPriceCents,
    initialStock,
    adminId,
  }: UpsertVariantParams,
): Promise<schema.Variant> {
  const cleanTitle = title?.trim();
  if (!cleanTitle) throw new CatalogError("El título de la variante es obligatorio", "VARIANT_TITLE_REQUIRED");

  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new CatalogError("El precio debe ser un número entero mayor o igual a 0", "PRICE_INVALID");
  }

  if (compareAtPriceCents !== undefined && compareAtPriceCents !== null) {
    if (!Number.isInteger(compareAtPriceCents) || compareAtPriceCents < 0) {
      throw new CatalogError("El precio de comparación debe ser un número entero mayor o igual a 0", "COMPARE_AT_PRICE_INVALID");
    }
    if (compareAtPriceCents < priceCents) {
      throw new CatalogError("El precio de comparación debe ser mayor o igual al precio", "COMPARE_AT_PRICE_LOWER");
    }
  }

  return await db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id, slug: products.slug })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!product) throw new CatalogError("Producto no encontrado", "PRODUCT_NOT_FOUND");

    let cleanSku = sku?.trim();
    if (!cleanSku) {
      cleanSku = await generateVariantSku(tx, {
        productSlug: product.slug,
        title: cleanTitle,
      });
    }

    const skuFilter = variantId
      ? and(eq(variants.sku, cleanSku), ne(variants.id, variantId))
      : eq(variants.sku, cleanSku);

    const duplicateSku = await tx
      .select({ id: variants.id })
      .from(variants)
      .where(skuFilter)
      .limit(1);

    if (duplicateSku.length > 0) {
      throw new CatalogError(`Ya existe una variante con el SKU "${cleanSku}"`, "SKU_CONFLICT");
    }

    try {
      let variant: schema.Variant;

      if (variantId) {
        const [existing] = await tx
          .select()
          .from(variants)
          .where(eq(variants.id, variantId))
          .limit(1);

        if (!existing) throw new CatalogError("Variante no encontrada", "VARIANT_NOT_FOUND");

        const [updated] = await tx
          .update(variants)
          .set({
            sku: cleanSku,
            title: cleanTitle,
            price_cents: priceCents,
            compare_at_price_cents: compareAtPriceCents ?? null,
            updated_at: sql`now()`,
          })
          .where(eq(variants.id, variantId))
          .returning();

        variant = updated;
      } else {
        const [created] = await tx
          .insert(variants)
          .values({
            product_id: productId,
            sku: cleanSku,
            title: cleanTitle,
            price_cents: priceCents,
            compare_at_price_cents: compareAtPriceCents ?? null,
          })
          .returning();

        variant = created;
      }

      await tx
        .insert(inventory)
        .values({ variant_id: variant.id, stock_on_hand: 0, stock_reserved: 0 })
        .onConflictDoNothing();

      if (!variantId && initialStock && initialStock > 0 && adminId) {
        await tx.execute(
          sql`select adjust_stock(
            ${variant.id}::uuid,
            ${initialStock}::integer,
            'restock'::text,
            null::text,
            ${adminId}::uuid
          )`,
        );
      }

      return variant;
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).code === "23505") {
        throw new CatalogError(`Ya existe una variante con el SKU "${cleanSku}"`, "SKU_CONFLICT", { cause: err });
      }
      throw err;
    }
  });
}

export interface SetVariantStockOnHandParams {
  variantId: string;
  targetStockOnHand: number;
  adminId: string;
  note?: string | null;
}

export interface SetVariantStockOnHandResult {
  stockOnHand: number;
  delta: number;
}

export async function setVariantStockOnHand(
  db: AdminCatalogDb,
  { variantId, targetStockOnHand, adminId, note }: SetVariantStockOnHandParams,
): Promise<SetVariantStockOnHandResult> {
  if (!Number.isInteger(targetStockOnHand) || targetStockOnHand < 0) {
    throw new CatalogError("El stock debe ser un número entero mayor o igual a 0", "STOCK_ADJUSTMENT_INVALID");
  }
  if (!adminId?.trim()) throw new CatalogError("El identificador del admin es obligatorio", "ADMIN_ID_REQUIRED");
  if (!variantId?.trim()) throw new CatalogError("El identificador de la variante es obligatorio", "VARIANT_ID_REQUIRED");

  return await db.transaction(async (tx) => {
    const [inv] = await tx
      .select({
        stockOnHand: inventory.stock_on_hand,
        stockReserved: inventory.stock_reserved,
      })
      .from(inventory)
      .where(eq(inventory.variant_id, variantId))
      .for("update")
      .limit(1);

    if (!inv) {
      const [variant] = await tx
        .select({ id: variants.id })
        .from(variants)
        .where(eq(variants.id, variantId))
        .limit(1);

      if (!variant) {
        throw new CatalogError("Variante no encontrada", "VARIANT_NOT_FOUND");
      }
    }

    const currentOnHand = inv?.stockOnHand ?? 0;
    const reserved = inv?.stockReserved ?? 0;

    if (targetStockOnHand < reserved) {
      throw new CatalogError(
        "El stock no puede ser menor a las unidades reservadas",
        "STOCK_LESS_THAN_RESERVED",
      );
    }

    const delta = targetStockOnHand - currentOnHand;

    if (delta === 0) {
      return { stockOnHand: currentOnHand, delta: 0 };
    }

    try {
      const result = await tx.execute(
        sql`select adjust_stock(
          ${variantId}::uuid,
          ${delta}::integer,
          'adjustment'::text,
          ${note?.trim() || null}::text,
          ${adminId}::uuid
        ) as adjust_stock`,
      );

      const resRow = result[0] as { adjust_stock: number } | undefined;
      return { stockOnHand: Number(resRow?.adjust_stock ?? targetStockOnHand), delta };
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).message.includes("AJUSTE_INVALIDO")) {
        throw new CatalogError(
          "El ajuste de stock no es válido: el stock resultante sería negativo o menor a lo reservado",
          "STOCK_ADJUSTMENT_INVALID",
          { cause: err },
        );
      }
      throw err;
    }
  });
}

export interface AdjustVariantStockParams {
  variantId: string;
  delta: number;
  adminId: string;
  note?: string | null;
}

export interface AdjustVariantStockResult {
  stockOnHand: number;
}

export async function adjustVariantStock(
  db: AdminCatalogDb,
  { variantId, delta, adminId, note }: AdjustVariantStockParams,
): Promise<AdjustVariantStockResult> {
  if (!Number.isInteger(delta) || delta === 0) {
    throw new CatalogError("El ajuste de stock debe ser un número entero distinto de 0", "STOCK_DELTA_ZERO");
  }
  if (!adminId?.trim()) throw new CatalogError("El identificador del admin es obligatorio", "ADMIN_ID_REQUIRED");
  if (!variantId?.trim()) throw new CatalogError("El identificador de la variante es obligatorio", "VARIANT_ID_REQUIRED");

  return await db.transaction(async (tx) => {
    const [variant] = await tx
      .select({ id: variants.id })
      .from(variants)
      .where(eq(variants.id, variantId))
      .limit(1);

    if (!variant) throw new CatalogError("Variante no encontrada", "VARIANT_NOT_FOUND");

    try {
      const result = await tx.execute(
        sql`select adjust_stock(
          ${variantId}::uuid,
          ${delta}::integer,
          'adjustment'::text,
          ${note?.trim() || null}::text,
          ${adminId}::uuid
        ) as adjust_stock`,
      );

      const row = result[0] as { adjust_stock: number } | undefined;
      return { stockOnHand: Number(row?.adjust_stock ?? 0) };
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).message.includes("AJUSTE_INVALIDO")) {
        throw new CatalogError(
          "El ajuste de stock no es válido: el stock resultante sería negativo o menor a lo reservado",
          "STOCK_ADJUSTMENT_INVALID",
          { cause: err },
        );
      }
      throw err;
    }
  });
}
