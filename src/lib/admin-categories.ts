import { and, asc, eq, inArray, ne, notInArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { categories, productCategories, products } from "./db/schema";
import type * as schema from "./db/schema";
import type { Locale } from "./i18n/config";
import { slugify } from "./admin-catalog";

export { slugify };

export type AdminCategoriesDb = PostgresJsDatabase<typeof schema>;
export type AdminCategoriesTx = Parameters<Parameters<AdminCategoriesDb["transaction"]>[0]>[0];

export type CategoryErrorCode =
  | "NAME_REQUIRED"
  | "NAME_EMPTY"
  | "SLUG_INVALID"
  | "SLUG_CONFLICT"
  | "CATEGORY_NOT_FOUND"
  | "PRODUCT_NOT_FOUND";

export class CategoryError extends Error {
  constructor(
    message: string,
    readonly code: CategoryErrorCode,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "CategoryError";
  }
}

// Drizzle wraps Postgres errors (DrizzleQueryError): code and message live in `cause`.
function pgError(err: unknown): { code?: string; message: string } {
  const cause = err instanceof Error ? err.cause : undefined;
  const source = cause && typeof cause === "object" ? cause : err;
  const code =
    source && typeof source === "object" && "code" in source
      ? String(source.code)
      : undefined;
  const message = source instanceof Error ? source.message : String(source);
  return { code, message };
}

export interface CategoryWithProductCount extends schema.Category {
  productCount: number;
}

/**
 * Lists all categories ordered by position ascending, then name ascending,
 * with productCount for each category computed in a single query via LEFT JOIN + COUNT.
 */
export async function listCategories(
  db: AdminCategoriesDb,
): Promise<CategoryWithProductCount[]> {
  const rows = await db
    .select({
      id: categories.id,
      parent_id: categories.parent_id,
      slug: categories.slug,
      name: categories.name,
      name_es: categories.name_es,
      description: categories.description,
      position: categories.position,
      is_active: categories.is_active,
      created_at: categories.created_at,
      updated_at: categories.updated_at,
      productCount: sql<number>`count(${productCategories.product_id})::int`,
    })
    .from(categories)
    .leftJoin(productCategories, eq(categories.id, productCategories.category_id))
    .groupBy(categories.id)
    .orderBy(asc(categories.position), asc(categories.name));

  return rows.map((row) => ({
    ...row,
    productCount: Number(row.productCount ?? 0),
  }));
}

export interface CreateCategoryParams {
  name: string;
  nameEs?: string | null;
  slug?: string | null;
}

export async function createCategory(
  db: AdminCategoriesDb,
  { name, nameEs, slug }: CreateCategoryParams,
): Promise<schema.Category> {
  const cleanName = name?.trim();
  if (!cleanName) {
    throw new CategoryError("El nombre de la categoría es obligatorio", "NAME_REQUIRED");
  }

  const cleanSlug = slug?.trim() ? slugify(slug) : slugify(cleanName);
  if (!cleanSlug) {
    throw new CategoryError("El slug de la categoría no es válido", "SLUG_INVALID");
  }

  const cleanNameEs = nameEs?.trim() || null;

  return await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, cleanSlug))
      .limit(1);

    if (existing.length > 0) {
      throw new CategoryError(`Ya existe una categoría con el slug "${cleanSlug}"`, "SLUG_CONFLICT");
    }

    const [posRow] = await tx
      .select({
        maxPos: sql<number | null>`max(${categories.position})`,
      })
      .from(categories);

    const nextPosition =
      posRow?.maxPos !== null && posRow?.maxPos !== undefined
        ? Number(posRow.maxPos) + 1
        : 0;

    try {
      const [category] = await tx
        .insert(categories)
        .values({
          name: cleanName,
          name_es: cleanNameEs,
          slug: cleanSlug,
          position: nextPosition,
        })
        .returning();

      return category;
    } catch (err: unknown) {
      if (err instanceof CategoryError) throw err;
      if (pgError(err).code === "23505") {
        throw new CategoryError(
          `Ya existe una categoría con el slug "${cleanSlug}"`,
          "SLUG_CONFLICT",
          { cause: err },
        );
      }
      throw err;
    }
  });
}

export interface UpdateCategoryParams {
  categoryId: string;
  name?: string;
  nameEs?: string | null;
  slug?: string | null;
  isActive?: boolean;
}

export async function updateCategory(
  db: AdminCategoriesDb,
  { categoryId, name, nameEs, slug, isActive }: UpdateCategoryParams,
): Promise<schema.Category> {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);

    if (!existing) {
      throw new CategoryError("Categoría no encontrada", "CATEGORY_NOT_FOUND");
    }

    if (name !== undefined && !name.trim()) {
      throw new CategoryError("El nombre no puede estar vacío", "NAME_EMPTY");
    }

    let nextSlug: string | undefined;
    if (slug !== undefined && slug !== null) {
      const cleanSlug = slugify(slug);
      if (!cleanSlug) {
        throw new CategoryError("El slug provisto no es válido", "SLUG_INVALID");
      }

      if (cleanSlug !== existing.slug) {
        const conflict = await tx
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.slug, cleanSlug), ne(categories.id, categoryId)))
          .limit(1);

        if (conflict.length > 0) {
          throw new CategoryError(
            `Ya existe una categoría con el slug "${cleanSlug}"`,
            "SLUG_CONFLICT",
          );
        }
      }
      nextSlug = cleanSlug;
    }

    try {
      const [updated] = await tx
        .update(categories)
        .set({
          updated_at: sql`now()`,
          ...(name !== undefined ? { name: name.trim() } : {}),
          ...(nameEs !== undefined ? { name_es: nameEs ? nameEs.trim() : null } : {}),
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(isActive !== undefined ? { is_active: isActive } : {}),
        })
        .where(eq(categories.id, categoryId))
        .returning();

      return updated;
    } catch (err: unknown) {
      if (err instanceof CategoryError) throw err;
      if (pgError(err).code === "23505") {
        throw new CategoryError(
          "Ya existe una categoría con ese slug",
          "SLUG_CONFLICT",
          { cause: err },
        );
      }
      throw err;
    }
  });
}

export interface DeleteCategoryParams {
  categoryId: string;
}

export async function deleteCategory(
  db: AdminCategoriesDb,
  { categoryId }: DeleteCategoryParams,
): Promise<schema.Category> {
  return await db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(categories)
      .where(eq(categories.id, categoryId))
      .returning();

    if (!deleted) {
      throw new CategoryError("Categoría no encontrada", "CATEGORY_NOT_FOUND");
    }

    return deleted;
  });
}

export interface SetProductCategoriesParams {
  productId: string;
  categoryIds: string[];
}

export async function setProductCategories(
  db: AdminCategoriesDb,
  { productId, categoryIds }: SetProductCategoriesParams,
): Promise<schema.ProductCategory[]> {
  return await db.transaction(async (tx) => {
    try {
      const [product] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);

      if (!product) {
        throw new CategoryError("Producto no encontrado", "PRODUCT_NOT_FOUND");
      }

      const uniqueCategoryIds = Array.from(new Set(categoryIds));

      if (uniqueCategoryIds.length > 0) {
        const found = await tx
          .select({ id: categories.id })
          .from(categories)
          .where(inArray(categories.id, uniqueCategoryIds));

        if (found.length !== uniqueCategoryIds.length) {
          throw new CategoryError("Una o más categorías no existen", "CATEGORY_NOT_FOUND");
        }
      }

      if (uniqueCategoryIds.length === 0) {
        await tx
          .delete(productCategories)
          .where(eq(productCategories.product_id, productId));
      } else {
        await tx
          .delete(productCategories)
          .where(
            and(
              eq(productCategories.product_id, productId),
              notInArray(productCategories.category_id, uniqueCategoryIds),
            ),
          );

        await tx
          .insert(productCategories)
          .values(
            uniqueCategoryIds.map((catId) => ({
              product_id: productId,
              category_id: catId,
            })),
          )
          .onConflictDoNothing();
      }

      const current = await tx
        .select()
        .from(productCategories)
        .where(eq(productCategories.product_id, productId));

      return current;
    } catch (err: unknown) {
      if (err instanceof CategoryError) throw err;
      const pgErr = pgError(err);
      if (pgErr.code === "22P02") {
        throw new CategoryError("Identificador inválido", "CATEGORY_NOT_FOUND", {
          cause: err,
        });
      }
      if (pgErr.code === "23503") {
        throw new CategoryError(
          "Referencia inválida de producto o categoría",
          "CATEGORY_NOT_FOUND",
          { cause: err },
        );
      }
      throw err;
    }
  });
}

/**
 * Pure helper function to resolve the display name for a category.
 * If locale is "es" and `name_es` has a non-empty value, returns `name_es`.
 * Otherwise, returns default `name`.
 */
export function categoryDisplayName(
  category: { name: string; name_es?: string | null; nameEs?: string | null },
  locale?: Locale | string,
): string {
  if (locale === "es") {
    const es = category.name_es ?? category.nameEs;
    if (es && es.trim().length > 0) {
      return es.trim();
    }
  }
  return category.name;
}
