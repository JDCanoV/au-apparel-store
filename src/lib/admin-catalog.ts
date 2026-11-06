import { and, eq, ne, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { inventory, products, variants } from "./db/schema";
import type * as schema from "./db/schema";

export type AdminCatalogDb = PostgresJsDatabase<typeof schema>;
export type AdminCatalogTx = Parameters<Parameters<AdminCatalogDb["transaction"]>[0]>[0];

/**
 * Domain error for catalog operations in the admin panel.
 */
export type CatalogErrorCode =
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
  | "STOCK_ADJUSTMENT_INVALID";

export class CatalogError extends Error {
  readonly code?: CatalogErrorCode;

  constructor(message: string, code?: CatalogErrorCode, options?: ErrorOptions);
  constructor(message: string, options?: ErrorOptions);
  constructor(
    message: string,
    codeOrOptions?: CatalogErrorCode | ErrorOptions,
    maybeOptions?: ErrorOptions,
  ) {
    const options = typeof codeOrOptions === "object" ? codeOrOptions : maybeOptions;
    super(message, options);
    this.name = "CatalogError";
    if (typeof codeOrOptions === "string") {
      this.code = codeOrOptions;
    }
  }
}

// Drizzle wraps Postgres errors (DrizzleQueryError): the code and RAISE text live in `cause`.
function pgError(err: unknown): { code?: string; message: string } {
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

export interface UpsertVariantParams {
  productId: string;
  variantId?: string;
  sku: string;
  title: string;
  priceCents: number;
  compareAtPriceCents?: number | null;
}

export async function upsertVariant(
  db: AdminCatalogDb,
  { productId, variantId, sku, title, priceCents, compareAtPriceCents }: UpsertVariantParams,
): Promise<schema.Variant> {
  const cleanSku = sku?.trim();
  if (!cleanSku) throw new CatalogError("El SKU es obligatorio", "SKU_REQUIRED");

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
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!product) throw new CatalogError("Producto no encontrado", "PRODUCT_NOT_FOUND");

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
