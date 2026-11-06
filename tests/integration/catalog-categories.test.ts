import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  getActiveCategoryBySlug,
  getActiveProductCards,
  getShopCategories,
} from "../../src/lib/catalog";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "catalog categories integration"
    : "catalog categories integration (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    async function createCategory(
      tx: Tx,
      params: {
        name: string;
        nameEs?: string | null;
        slug: string;
        isActive?: boolean;
        position?: number;
      },
    ) {
      const [row] = await tx<{ id: string; slug: string; name: string; name_es: string | null }[]>`
        insert into categories (name, name_es, slug, is_active, position)
        values (
          ${params.name},
          ${params.nameEs ?? null},
          ${params.slug},
          ${params.isActive ?? true},
          ${params.position ?? 0}
        )
        returning id, slug, name, name_es
      `;
      return row;
    }

    async function createProductWithVariant(
      tx: Tx,
      params: {
        title: string;
        slug: string;
        status?: "active" | "draft" | "archived";
      },
    ) {
      const [product] = await tx<{ id: string; slug: string; title: string }[]>`
        insert into products (title, slug, status, published_at)
        values (
          ${params.title},
          ${params.slug},
          ${params.status ?? "active"},
          now()
        )
        returning id, slug, title
      `;

      const sku = `SKU-${crypto.randomUUID().slice(0, 8)}`;
      const [variant] = await tx<{ id: string }[]>`
        insert into variants (product_id, sku, title, price_cents, position)
        values (${product.id}, ${sku}, 'Default', 3500, 0)
        returning id
      `;

      await tx`
        insert into inventory (variant_id, stock_on_hand)
        values (${variant.id}, 15)
      `;

      return product;
    }

    async function linkProductToCategory(
      tx: Tx,
      productId: string,
      categoryId: string,
    ) {
      await tx`
        insert into product_categories (product_id, category_id)
        values (${productId}, ${categoryId})
      `;
    }

    it("active product in active category appears with the category filter, while other products do not", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const catA = await createCategory(tx, {
          name: `Category A ${tag}`,
          nameEs: `Categoría A ${tag}`,
          slug: `cat-a-${tag}`,
          isActive: true,
        });

        const catB = await createCategory(tx, {
          name: `Category B ${tag}`,
          nameEs: `Categoría B ${tag}`,
          slug: `cat-b-${tag}`,
          isActive: true,
        });

        const prodA = await createProductWithVariant(tx, {
          title: `Product A ${tag}`,
          slug: `prod-a-${tag}`,
          status: "active",
        });
        await linkProductToCategory(tx, prodA.id, catA.id);

        const prodB = await createProductWithVariant(tx, {
          title: `Product B ${tag}`,
          slug: `prod-b-${tag}`,
          status: "active",
        });
        await linkProductToCategory(tx, prodB.id, catB.id);

        // Filter by catA
        const cardsCatA = await getActiveProductCards({
          categorySlug: catA.slug,
          db,
        });
        const idsA = cardsCatA.map((c) => c.id);
        expect(idsA).toContain(prodA.id);
        expect(idsA).not.toContain(prodB.id);

        // Filter by catB
        const cardsCatB = await getActiveProductCards({
          categorySlug: catB.slug,
          db,
        });
        const idsB = cardsCatB.map((c) => c.id);
        expect(idsB).toContain(prodB.id);
        expect(idsB).not.toContain(prodA.id);
      }));

    it("product in hidden category does not appear when filtered by that hidden category", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const catHidden = await createCategory(tx, {
          name: `Hidden Cat ${tag}`,
          slug: `hidden-cat-${tag}`,
          isActive: false,
        });

        const prod = await createProductWithVariant(tx, {
          title: `Hidden Cat Prod ${tag}`,
          slug: `hidden-cat-prod-${tag}`,
          status: "active",
        });
        await linkProductToCategory(tx, prod.id, catHidden.id);

        const cards = await getActiveProductCards({
          categorySlug: catHidden.slug,
          db,
        });
        expect(cards).toEqual([]);
      }));

    it("getShopCategories does not return categories without active products and respects position order", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        // Category with no products
        const catEmpty = await createCategory(tx, {
          name: `Empty Cat ${tag}`,
          slug: `empty-cat-${tag}`,
          isActive: true,
          position: 0,
        });

        // Category with only a draft product
        const catDraft = await createCategory(tx, {
          name: `Draft Cat ${tag}`,
          slug: `draft-cat-${tag}`,
          isActive: true,
          position: 1,
        });
        const draftProd = await createProductWithVariant(tx, {
          title: `Draft Prod ${tag}`,
          slug: `draft-prod-${tag}`,
          status: "draft",
        });
        await linkProductToCategory(tx, draftProd.id, catDraft.id);

        // Category that is hidden, but has an active product
        const catHidden = await createCategory(tx, {
          name: `Hidden Cat ${tag}`,
          slug: `hidden-cat-${tag}`,
          isActive: false,
          position: 2,
        });
        const activeProdHidden = await createProductWithVariant(tx, {
          title: `Prod in Hidden Cat ${tag}`,
          slug: `prod-hidden-${tag}`,
          status: "active",
        });
        await linkProductToCategory(tx, activeProdHidden.id, catHidden.id);

        // Active category 1 (position 20)
        const catActive1 = await createCategory(tx, {
          name: `Zebra Active ${tag}`,
          nameEs: `Cebra Activa ${tag}`,
          slug: `zebra-active-${tag}`,
          isActive: true,
          position: 20,
        });
        const activeProd1 = await createProductWithVariant(tx, {
          title: `Active Prod 1 ${tag}`,
          slug: `active-prod-1-${tag}`,
          status: "active",
        });
        await linkProductToCategory(tx, activeProd1.id, catActive1.id);

        // Active category 2 (position 10)
        const catActive2 = await createCategory(tx, {
          name: `Alpha Active ${tag}`,
          nameEs: `Alfa Activa ${tag}`,
          slug: `alpha-active-${tag}`,
          isActive: true,
          position: 10,
        });
        const activeProd2 = await createProductWithVariant(tx, {
          title: `Active Prod 2 ${tag}`,
          slug: `active-prod-2-${tag}`,
          status: "active",
        });
        await linkProductToCategory(tx, activeProd2.id, catActive2.id);

        const shopCats = await getShopCategories(db);
        const slugs = shopCats.map((c) => c.slug);

        expect(slugs).not.toContain(catEmpty.slug);
        expect(slugs).not.toContain(catDraft.slug);
        expect(slugs).not.toContain(catHidden.slug);

        expect(slugs).toContain(catActive1.slug);
        expect(slugs).toContain(catActive2.slug);

        // Order check: position 10 must appear before position 20
        const index2 = slugs.indexOf(catActive2.slug);
        const index1 = slugs.indexOf(catActive1.slug);
        expect(index2).toBeLessThan(index1);

        const foundCat1 = shopCats.find((c) => c.slug === catActive1.slug);
        expect(foundCat1).toBeDefined();
        expect(foundCat1?.name).toBe(`Zebra Active ${tag}`);
        expect(foundCat1?.name_es).toBe(`Cebra Activa ${tag}`);
      }));

    it("getActiveCategoryBySlug returns active category and null for hidden or non-existent", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const activeCat = await createCategory(tx, {
          name: `Active Cat ${tag}`,
          nameEs: `Cat Activa ${tag}`,
          slug: `active-cat-${tag}`,
          isActive: true,
        });

        const hiddenCat = await createCategory(tx, {
          name: `Hidden Cat ${tag}`,
          slug: `hidden-cat-${tag}`,
          isActive: false,
        });

        const foundActive = await getActiveCategoryBySlug(activeCat.slug, db);
        expect(foundActive).not.toBeNull();
        expect(foundActive?.slug).toBe(activeCat.slug);
        expect(foundActive?.name).toBe(activeCat.name);
        expect(foundActive?.name_es).toBe(activeCat.name_es);

        const foundHidden = await getActiveCategoryBySlug(hiddenCat.slug, db);
        expect(foundHidden).toBeNull();

        const notFound = await getActiveCategoryBySlug("non-existent-slug", db);
        expect(notFound).toBeNull();
      }));
  },
);
