import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  CategoryError,
  createCategory,
  deleteCategory,
  listCategories,
  setProductCategories,
  updateCategory,
} from "../../src/lib/admin-categories";
import { createProduct } from "../../src/lib/admin-catalog";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "admin categories domain logic"
    : "admin categories domain logic (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
  () => {
    const sql = postgres(url ?? "", { max: 1, onnotice: () => {} });
    afterAll(() => sql.end());

    async function inTx(fn: (tx: Tx) => Promise<void>) {
      try {
        await sql.begin(async (tx) => {
          await fn(tx);
          throw ROLLBACK;
        });
      } catch (err) {
        if (err !== ROLLBACK) throw err;
      }
    }

    function createTestDb(tx: Tx) {
      (tx as any).options = sql.options;
      (tx as any).begin = tx.savepoint;
      return drizzle(tx as any, { schema });
    }

    it("creates category autogenerating slug from name and assigns position = max + 1", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const cat1 = await createCategory(db, {
          name: `Remeras Urbanas ${tag}`,
          nameEs: `Remeras Urbanas ${tag} ES`,
        });

        expect(cat1.name).toBe(`Remeras Urbanas ${tag}`);
        expect(cat1.name_es).toBe(`Remeras Urbanas ${tag} ES`);
        expect(cat1.slug).toBe(`remeras-urbanas-${tag}`);
        expect(cat1.is_active).toBe(true);

        const cat2 = await createCategory(db, {
          name: `Pantalones Cargo ${tag}`,
        });

        expect(cat2.position).toBe(cat1.position + 1);
        expect(cat2.slug).toBe(`pantalones-cargo-${tag}`);
      }));

    it("throws CategoryError with SLUG_CONFLICT on duplicate category slug", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 8);
        const customSlug = `cat-slug-${tag}`;

        await createCategory(db, {
          name: "Categoría A",
          slug: customSlug,
        });

        await expect(
          createCategory(db, {
            name: "Categoría B",
            slug: customSlug,
          }),
        ).rejects.toThrow(CategoryError);

        try {
          await createCategory(db, {
            name: "Categoría C",
            slug: customSlug,
          });
        } catch (err) {
          expect(err).toBeInstanceOf(CategoryError);
          expect((err as CategoryError).code).toBe("SLUG_CONFLICT");
        }
      }));

    it("renames category and preserves existing slug when slug is not provided", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const cat = await createCategory(db, {
          name: "Original Name",
          nameEs: "Nombre Original",
        });

        const updated = await updateCategory(db, {
          categoryId: cat.id,
          name: "Renamed Name",
          nameEs: "Nombre Renombrado",
        });

        expect(updated.name).toBe("Renamed Name");
        expect(updated.name_es).toBe("Nombre Renombrado");
        expect(updated.slug).toBe(cat.slug);
      }));

    it("updates category is_active to false", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const cat = await createCategory(db, {
          name: "Active Category",
        });
        expect(cat.is_active).toBe(true);

        const deactivated = await updateCategory(db, {
          categoryId: cat.id,
          isActive: false,
        });

        expect(deactivated.is_active).toBe(false);
      }));

    it("setProductCategories assigns 2 categories, then 1, then 0", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, {
          title: `Product For Categories ${crypto.randomUUID().slice(0, 6)}`,
        });

        const cat1 = await createCategory(db, { name: `Cat 1 ${crypto.randomUUID().slice(0, 6)}` });
        const cat2 = await createCategory(db, { name: `Cat 2 ${crypto.randomUUID().slice(0, 6)}` });

        // Assign 2 categories
        const res2 = await setProductCategories(db, {
          productId: product.id,
          categoryIds: [cat1.id, cat2.id],
        });
        expect(res2).toHaveLength(2);

        const linksAfter2 = await tx<{ category_id: string }[]>`
          select category_id from product_categories where product_id = ${product.id} order by category_id asc
        `;
        expect(linksAfter2).toHaveLength(2);

        // Then update to 1 category (keep cat1 only)
        const res1 = await setProductCategories(db, {
          productId: product.id,
          categoryIds: [cat1.id],
        });
        expect(res1).toHaveLength(1);

        const linksAfter1 = await tx<{ category_id: string }[]>`
          select category_id from product_categories where product_id = ${product.id}
        `;
        expect(linksAfter1).toHaveLength(1);
        expect(linksAfter1[0].category_id).toBe(cat1.id);

        // Then update to 0 categories
        const res0 = await setProductCategories(db, {
          productId: product.id,
          categoryIds: [],
        });
        expect(res0).toHaveLength(0);

        const linksAfter0 = await tx<{ category_id: string }[]>`
          select category_id from product_categories where product_id = ${product.id}
        `;
        expect(linksAfter0).toHaveLength(0);
      }));

    it("setProductCategories throws CategoryError when product or category is not found", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const nonExistentProductId = crypto.randomUUID();
        const nonExistentCategoryId = crypto.randomUUID();

        const cat = await createCategory(db, { name: "Existing Cat" });
        const product = await createProduct(db, { title: "Existing Product" });

        await expect(
          setProductCategories(db, {
            productId: nonExistentProductId,
            categoryIds: [cat.id],
          }),
        ).rejects.toThrow(CategoryError);

        await expect(
          setProductCategories(db, {
            productId: product.id,
            categoryIds: [nonExistentCategoryId],
          }),
        ).rejects.toThrow(CategoryError);
      }));

    it("deleting a category with products removes the link via cascade while product still exists", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, {
          title: `Cascade Test Product ${crypto.randomUUID().slice(0, 6)}`,
        });
        const category = await createCategory(db, {
          name: `Cascade Test Category ${crypto.randomUUID().slice(0, 6)}`,
        });

        await setProductCategories(db, {
          productId: product.id,
          categoryIds: [category.id],
        });

        const linksBefore = await tx<{ category_id: string }[]>`
          select category_id from product_categories where product_id = ${product.id}
        `;
        expect(linksBefore).toHaveLength(1);

        // Delete the category
        const deleted = await deleteCategory(db, { categoryId: category.id });
        expect(deleted.id).toBe(category.id);

        // Product still exists in products table
        const [persistedProduct] = await tx<{ id: string }[]>`
          select id from products where id = ${product.id}
        `;
        expect(persistedProduct?.id).toBe(product.id);

        // Link in product_categories is gone
        const linksAfter = await tx<{ category_id: string }[]>`
          select category_id from product_categories where product_id = ${product.id}
        `;
        expect(linksAfter).toHaveLength(0);

        // Deleting again throws CategoryError
        await expect(
          deleteCategory(db, { categoryId: category.id }),
        ).rejects.toThrow(CategoryError);
      }));

    it("listCategories returns all categories ordered by position, name with correct productCount", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const suffix = crypto.randomUUID().slice(0, 6);

        const catA = await createCategory(db, { name: `Alpha ${suffix}` });
        const catB = await createCategory(db, { name: `Beta ${suffix}` });

        const prod1 = await createProduct(db, { title: `Prod 1 ${suffix}` });
        const prod2 = await createProduct(db, { title: `Prod 2 ${suffix}` });

        // Assign both products to catA, and 0 products to catB
        await setProductCategories(db, {
          productId: prod1.id,
          categoryIds: [catA.id],
        });
        await setProductCategories(db, {
          productId: prod2.id,
          categoryIds: [catA.id],
        });

        const list = await listCategories(db);

        const foundA = list.find((c) => c.id === catA.id);
        const foundB = list.find((c) => c.id === catB.id);

        expect(foundA).toBeDefined();
        expect(foundA!.productCount).toBe(2);

        expect(foundB).toBeDefined();
        expect(foundB!.productCount).toBe(0);

        // Verify ordering: positions are non-decreasing
        for (let i = 0; i < list.length - 1; i++) {
          const current = list[i];
          const next = list[i + 1];
          if (current.position === next.position) {
            expect(current.name.localeCompare(next.name)).toBeLessThanOrEqual(0);
          } else {
            expect(current.position).toBeLessThan(next.position);
          }
        }
      }));
  },
);
