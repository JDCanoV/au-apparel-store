import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import { getLowStockVariants } from "../../src/lib/admin-dashboard";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "admin dashboard integration"
    : "admin dashboard integration (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    async function createProductWithVariant(
      tx: Tx,
      params: {
        title: string;
        slug: string;
        status?: "active" | "draft" | "archived";
        variantTitle?: string;
        variantStatus?: "active" | "archived";
        trackInventory?: boolean;
        allowBackorder?: boolean;
        initialStock?: number;
        lowStockThreshold?: number;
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
        insert into variants (
          product_id, sku, title, price_cents, position,
          status, track_inventory, allow_backorder
        )
        values (
          ${product.id},
          ${sku},
          ${params.variantTitle ?? "M"},
          3500,
          0,
          ${params.variantStatus ?? "active"},
          ${params.trackInventory ?? true},
          ${params.allowBackorder ?? false}
        )
        returning id
      `;

      await tx`
        insert into inventory (variant_id, stock_on_hand, low_stock_threshold)
        values (${variant.id}, ${params.initialStock ?? 10}, ${params.lowStockThreshold ?? 2})
      `;

      return { product, variantId: variant.id };
    }

    async function adjustStock(
      tx: Tx,
      variantId: string,
      delta: number,
      note = "test adjustment",
    ) {
      await tx`
        select adjust_stock(
          ${variantId}::uuid,
          ${delta}::integer,
          'adjustment'::text,
          ${note}::text,
          null
        )
      `;
    }

    it("orders sold out variants first, includes low stock, and excludes well-stocked items", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        // Product A: 10 stock initially -> adjusted -10 to 0 (sold out)
        const itemA = await createProductWithVariant(tx, {
          title: `Soldout Product ${tag}`,
          slug: `soldout-prod-${tag}`,
          status: "active",
          variantTitle: "S",
          initialStock: 10,
          lowStockThreshold: 2,
        });
        await adjustStock(tx, itemA.variantId, -10);

        // Product B: 10 stock initially -> adjusted -8 to 2 (low stock)
        const itemB = await createProductWithVariant(tx, {
          title: `LowStock Product ${tag}`,
          slug: `lowstock-prod-${tag}`,
          status: "active",
          variantTitle: "L",
          initialStock: 10,
          lowStockThreshold: 2,
        });
        await adjustStock(tx, itemB.variantId, -8);

        // Product C: 10 stock initially (above threshold of 2)
        const itemC = await createProductWithVariant(tx, {
          title: `InStock Product ${tag}`,
          slug: `instock-prod-${tag}`,
          status: "active",
          variantTitle: "XL",
          initialStock: 10,
          lowStockThreshold: 2,
        });

        const results = await getLowStockVariants({ db, limit: 100 });
        const variantIds = results.map((r) => r.variantId);

        // In-stock item must not be included
        expect(variantIds).not.toContain(itemC.variantId);

        // Sold out and low stock must be included
        expect(variantIds).toContain(itemA.variantId);
        expect(variantIds).toContain(itemB.variantId);

        const foundA = results.find((r) => r.variantId === itemA.variantId)!;
        expect(foundA.stockAvailable).toBe(0);
        expect(foundA.isSoldOut).toBe(true);
        expect(foundA.variantTitle).toBe("S");

        const foundB = results.find((r) => r.variantId === itemB.variantId)!;
        expect(foundB.stockAvailable).toBe(2);
        expect(foundB.isSoldOut).toBe(false);
        expect(foundB.variantTitle).toBe("L");

        // Sold out (0) must precede low stock (2)
        const indexA = variantIds.indexOf(itemA.variantId);
        const indexB = variantIds.indexOf(itemB.variantId);
        expect(indexA).toBeLessThan(indexB);
      }));

    it("ignores draft products, archived variants, allow_backorder=true, and track_inventory=false", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        // 1. Draft product with 0 stock
        const draftProd = await createProductWithVariant(tx, {
          title: `Draft Product ${tag}`,
          slug: `draft-prod-${tag}`,
          status: "draft",
          initialStock: 10,
        });
        await adjustStock(tx, draftProd.variantId, -10);

        // 2. Active product with archived variant and 0 stock
        const archivedVariant = await createProductWithVariant(tx, {
          title: `Archived Variant Prod ${tag}`,
          slug: `archived-var-prod-${tag}`,
          status: "active",
          variantStatus: "archived",
          initialStock: 10,
        });
        await adjustStock(tx, archivedVariant.variantId, -10);

        // 3. Variant with allow_backorder=true and 0 stock
        const backorderVariant = await createProductWithVariant(tx, {
          title: `Backorder Prod ${tag}`,
          slug: `backorder-prod-${tag}`,
          status: "active",
          allowBackorder: true,
          initialStock: 10,
        });
        await adjustStock(tx, backorderVariant.variantId, -10);

        // 4. Variant with track_inventory=false and 0 stock
        const untrackedVariant = await createProductWithVariant(tx, {
          title: `Untracked Prod ${tag}`,
          slug: `untracked-prod-${tag}`,
          status: "active",
          trackInventory: false,
          initialStock: 10,
        });
        await adjustStock(tx, untrackedVariant.variantId, -10);

        const results = await getLowStockVariants({ db, limit: 100 });
        const variantIds = results.map((r) => r.variantId);

        expect(variantIds).not.toContain(draftProd.variantId);
        expect(variantIds).not.toContain(archivedVariant.variantId);
        expect(variantIds).not.toContain(backorderVariant.variantId);
        expect(variantIds).not.toContain(untrackedVariant.variantId);
      }));

    it("respects the limit option", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 6);

        for (let i = 0; i < 4; i++) {
          const item = await createProductWithVariant(tx, {
            title: `Limit Prod ${tag} ${i}`,
            slug: `limit-prod-${tag}-${i}`,
            status: "active",
            initialStock: 10,
          });
          await adjustStock(tx, item.variantId, -10);
        }

        const limited = await getLowStockVariants({ db, limit: 2 });
        expect(limited.length).toBe(2);
      }));
  },
);
