import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  countActiveProducts,
  getActiveProductCards,
} from "../../src/lib/catalog";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "catalog pagination integration"
    : "catalog pagination integration (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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
        slug: string;
        isActive?: boolean;
        position?: number;
      },
    ) {
      const [row] = await tx<{ id: string; slug: string; name: string }[]>`
        insert into categories (name, slug, is_active, position)
        values (
          ${params.name},
          ${params.slug},
          ${params.isActive ?? true},
          ${params.position ?? 0}
        )
        returning id, slug, name
      `;
      return row;
    }

    async function createProductWithVariant(
      tx: Tx,
      params: {
        title: string;
        slug: string;
        status?: "active" | "draft" | "archived";
        publishedAt?: Date | string;
      },
    ) {
      const published =
        params.publishedAt instanceof Date
          ? params.publishedAt.toISOString()
          : typeof params.publishedAt === "string"
            ? params.publishedAt
            : new Date().toISOString();

      const [product] = await tx<{ id: string; slug: string; title: string }[]>`
        insert into products (title, slug, status, published_at)
        values (
          ${params.title},
          ${params.slug},
          ${params.status ?? "active"},
          ${published}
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

    it("countActiveProducts matches total and filters by category correctly", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const catA = await createCategory(tx, {
          name: `Category A ${tag}`,
          slug: `cat-a-${tag}`,
          isActive: true,
        });
        const catB = await createCategory(tx, {
          name: `Category B ${tag}`,
          slug: `cat-b-${tag}`,
          isActive: true,
        });

        // 3 active in Cat A
        for (let i = 1; i <= 3; i++) {
          const p = await createProductWithVariant(tx, {
            title: `Product A${i} ${tag}`,
            slug: `prod-a${i}-${tag}`,
            status: "active",
          });
          await linkProductToCategory(tx, p.id, catA.id);
        }

        // 2 active in Cat B
        for (let i = 1; i <= 2; i++) {
          const p = await createProductWithVariant(tx, {
            title: `Product B${i} ${tag}`,
            slug: `prod-b${i}-${tag}`,
            status: "active",
          });
          await linkProductToCategory(tx, p.id, catB.id);
        }

        // 1 draft in Cat A (should be excluded from active count)
        const draftA = await createProductWithVariant(tx, {
          title: `Draft A ${tag}`,
          slug: `draft-a-${tag}`,
          status: "draft",
        });
        await linkProductToCategory(tx, draftA.id, catA.id);

        const countCatA = await countActiveProducts({
          categorySlug: catA.slug,
          db,
        });
        expect(countCatA).toBe(3);

        const countCatB = await countActiveProducts({
          categorySlug: catB.slug,
          db,
        });
        expect(countCatB).toBe(2);

        const countNonExistent = await countActiveProducts({
          categorySlug: `non-existent-${tag}`,
          db,
        });
        expect(countNonExistent).toBe(0);
      }));

    it("paginates products without repeating or losing items and matches countActiveProducts", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const cat = await createCategory(tx, {
          name: `Paginated Cat ${tag}`,
          slug: `paginated-cat-${tag}`,
          isActive: true,
        });

        // Create 7 active products in this category
        const createdIds: string[] = [];
        for (let i = 1; i <= 7; i++) {
          // Stagger published_at to verify deterministic ordering
          const p = await createProductWithVariant(tx, {
            title: `Item ${String(i).padStart(2, "0")} ${tag}`,
            slug: `item-${i}-${tag}`,
            status: "active",
            publishedAt: new Date(Date.now() - (10 - i) * 60_000),
          });
          await linkProductToCategory(tx, p.id, cat.id);
          createdIds.push(p.id);
        }

        // Count should equal 7
        const total = await countActiveProducts({
          categorySlug: cat.slug,
          db,
        });
        expect(total).toBe(7);

        // Fetch page 1 (limit: 3, offset: 0)
        const page1 = await getActiveProductCards({
          categorySlug: cat.slug,
          limit: 3,
          offset: 0,
          db,
        });
        expect(page1).toHaveLength(3);

        // Fetch page 2 (limit: 3, offset: 3)
        const page2 = await getActiveProductCards({
          categorySlug: cat.slug,
          limit: 3,
          offset: 3,
          db,
        });
        expect(page2).toHaveLength(3);

        // Fetch page 3 (limit: 3, offset: 6)
        const page3 = await getActiveProductCards({
          categorySlug: cat.slug,
          limit: 3,
          offset: 6,
          db,
        });
        expect(page3).toHaveLength(1);

        // Fetch page 4 (limit: 3, offset: 9) -> empty
        const page4 = await getActiveProductCards({
          categorySlug: cat.slug,
          limit: 3,
          offset: 9,
          db,
        });
        expect(page4).toHaveLength(0);

        // Collect all IDs across pages
        const allFetchedIds = [
          ...page1.map((p) => p.id),
          ...page2.map((p) => p.id),
          ...page3.map((p) => p.id),
        ];

        // 1. Total matches
        expect(allFetchedIds).toHaveLength(total);

        // 2. No duplicates across pages
        const uniqueIds = new Set(allFetchedIds);
        expect(uniqueIds.size).toBe(total);

        // 3. No products lost: all created IDs are in the fetched set
        for (const id of createdIds) {
          expect(uniqueIds.has(id)).toBe(true);
        }

        // 4. Each returned card has its variants correctly attached
        for (const card of [...page1, ...page2, ...page3]) {
          expect(card.variants.length).toBeGreaterThan(0);
          expect(card.variants[0].priceCents).toBe(3500);
        }
      }));

    it("paginates stably when limit is not specified but offset is", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        const cat = await createCategory(tx, {
          name: `Offset Cat ${tag}`,
          slug: `offset-cat-${tag}`,
          isActive: true,
        });

        for (let i = 1; i <= 4; i++) {
          const p = await createProductWithVariant(tx, {
            title: `Alpha ${i} ${tag}`,
            slug: `alpha-${i}-${tag}`,
            status: "active",
          });
          await linkProductToCategory(tx, p.id, cat.id);
        }

        const all = await getActiveProductCards({
          categorySlug: cat.slug,
          db,
        });
        expect(all).toHaveLength(4);

        const offset2 = await getActiveProductCards({
          categorySlug: cat.slug,
          offset: 2,
          db,
        });
        expect(offset2).toHaveLength(2);
        expect(offset2.map((p) => p.id)).toEqual(all.slice(2).map((p) => p.id));
      }));
  },
);
