import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  adjustVariantStock,
  CatalogError,
  createProduct,
  setProductStatus,
  updateProduct,
  upsertVariant,
} from "../../src/lib/admin-catalog";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "admin catalog domain logic"
    : "admin catalog domain logic (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    async function getAdminId(tx: Tx): Promise<string> {
      const [admin] = await tx<{ id: string }[]>`
        select id from auth.users where email = 'admin@local.test' limit 1`;
      if (admin?.id) return admin.id;

      const [anyUser] = await tx<{ id: string }[]>`select id from auth.users limit 1`;
      if (anyUser?.id) return anyUser.id;

      const id = crypto.randomUUID();
      await tx`insert into auth.users (id, email) values (${id}, 'admin@local.test')`;
      return id;
    }

    it("autogenerates slug from title and defaults status to draft", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, {
          title: "Remera Básica Negra",
        });

        expect(product.slug).toBe("remera-basica-negra");
        expect(product.title).toBe("Remera Básica Negra");
        expect(product.status).toBe("draft");
        expect(product.published_at).toBeNull();
      }));

    it("throws CatalogError on duplicate product slug", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const tag = crypto.randomUUID().slice(0, 8);
        const customSlug = `slug-test-${tag}`;

        await createProduct(db, {
          title: "Producto 1",
          slug: customSlug,
        });

        await expect(
          createProduct(db, {
            title: "Producto 2",
            slug: customSlug,
          }),
        ).rejects.toThrow(CatalogError);
      }));

    it("updates product fields correctly", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, {
          title: "Original Title",
          description: "Original Description",
        });

        const updated = await updateProduct(db, {
          productId: product.id,
          title: "Updated Title",
          description: "Updated Description",
        });

        expect(updated.title).toBe("Updated Title");
        expect(updated.description).toBe("Updated Description");
        expect(updated.slug).toBe(product.slug);
      }));

    it("setting status to active sets published_at timestamp if null", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, {
          title: "Test Active Status",
        });

        expect(product.published_at).toBeNull();

        const activeProduct = await setProductStatus(db, {
          productId: product.id,
          status: "active",
        });

        expect(activeProduct.status).toBe("active");
        expect(activeProduct.published_at).not.toBeNull();

        const firstPublishedAt = activeProduct.published_at;

        // Changing to archived and back to active does not overwrite published_at
        await setProductStatus(db, {
          productId: product.id,
          status: "archived",
        });

        const reactivated = await setProductStatus(db, {
          productId: product.id,
          status: "active",
        });

        expect(reactivated.published_at?.getTime()).toBe(
          firstPublishedAt?.getTime(),
        );
      }));

    it("upsertVariant creates variant and initializes inventory row with stock 0", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, { title: "Variant Host" });
        const sku = `SKU-${crypto.randomUUID().slice(0, 8)}`;

        const variant = await upsertVariant(db, {
          productId: product.id,
          sku,
          title: "Negro / M",
          priceCents: 3500,
          compareAtPriceCents: 4500,
        });

        expect(variant.id).toBeDefined();
        expect(variant.sku).toBe(sku);
        expect(variant.price_cents).toBe(3500);
        expect(variant.compare_at_price_cents).toBe(4500);

        const [inv] = await tx<
          { stock_on_hand: number; stock_reserved: number }[]
        >`select stock_on_hand, stock_reserved from inventory where variant_id = ${variant.id}`;
        expect(inv).toEqual({ stock_on_hand: 0, stock_reserved: 0 });
      }));

    it("upsertVariant throws CatalogError when compare_at_price_cents is lower than price_cents", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, { title: "Compare At Host" });
        const sku = `SKU-${crypto.randomUUID().slice(0, 8)}`;

        await expect(
          upsertVariant(db, {
            productId: product.id,
            sku,
            title: "Talla S",
            priceCents: 5000,
            compareAtPriceCents: 3000,
          }),
        ).rejects.toThrow(CatalogError);
      }));

    it("upsertVariant throws CatalogError on duplicate SKU", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const product = await createProduct(db, { title: "Duplicate SKU Host" });
        const sku = `SKU-${crypto.randomUUID().slice(0, 8)}`;

        await upsertVariant(db, {
          productId: product.id,
          sku,
          title: "Original",
          priceCents: 2000,
        });

        await expect(
          upsertVariant(db, {
            productId: product.id,
            sku,
            title: "Duplicate",
            priceCents: 2500,
          }),
        ).rejects.toThrow(CatalogError);
      }));

    it("adjustVariantStock +5 then -2 yields stock_on_hand 3 and records movements", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);
        const product = await createProduct(db, { title: "Stock Product" });
        const sku = `SKU-${crypto.randomUUID().slice(0, 8)}`;

        const variant = await upsertVariant(db, {
          productId: product.id,
          sku,
          title: "Azul / L",
          priceCents: 4000,
        });

        const res1 = await adjustVariantStock(db, {
          variantId: variant.id,
          delta: 5,
          adminId,
          note: "Ingreso inicial de mercaderia",
        });
        expect(res1.stockOnHand).toBe(5);

        const res2 = await adjustVariantStock(db, {
          variantId: variant.id,
          delta: -2,
          adminId,
          note: "Ajuste por inventario",
        });
        expect(res2.stockOnHand).toBe(3);

        const [inv] = await tx<{ stock_on_hand: number }[]>`
          select stock_on_hand from inventory where variant_id = ${variant.id}`;
        expect(inv.stock_on_hand).toBe(3);

        const movements = await tx<
          { delta: number; reason: string; note: string; created_by: string }[]
        >`select delta, reason, note, created_by::text
          from inventory_movements
          where variant_id = ${variant.id}
          order by created_at asc`;

        expect(movements).toHaveLength(2);
        expect(movements[0].delta).toBe(5);
        expect(movements[0].reason).toBe("adjustment");
        expect(movements[0].note).toBe("Ingreso inicial de mercaderia");
        expect(movements[0].created_by).toBe(adminId);

        expect(movements[1].delta).toBe(-2);
        expect(movements[1].reason).toBe("adjustment");
        expect(movements[1].note).toBe("Ajuste por inventario");
        expect(movements[1].created_by).toBe(adminId);
      }));

    it("adjustVariantStock -10 throws CatalogError and leaves stock intact", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);
        const product = await createProduct(db, { title: "Negative Stock Test" });
        const sku = `SKU-${crypto.randomUUID().slice(0, 8)}`;

        const variant = await upsertVariant(db, {
          productId: product.id,
          sku,
          title: "Blanco / S",
          priceCents: 2000,
        });

        await adjustVariantStock(db, {
          variantId: variant.id,
          delta: 3,
          adminId,
        });

        let caughtError: unknown;
        try {
          await adjustVariantStock(db, {
            variantId: variant.id,
            delta: -10,
            adminId,
          });
        } catch (err) {
          caughtError = err;
        }

        expect((caughtError as CatalogError).message).toMatch(/stock resultante sería negativo/);
        expect((caughtError as CatalogError).cause).toBeDefined();

        const [inv] = await tx<{ stock_on_hand: number }[]>`
          select stock_on_hand from inventory where variant_id = ${variant.id}`;
        expect(inv.stock_on_hand).toBe(3);
      }));

    it("verifies full acceptance lifecycle: create Remera Test, add TEST-M, adjust stock +5, publish, archive", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const suffix = crypto.randomUUID().slice(0, 8);
        // 1) Crear producto "Remera Test" (slug remera-test)
        const product = await createProduct(db, {
          title: "Remera Test",
          slug: `remera-test-${suffix}`,
        });
        expect(product.title).toBe("Remera Test");
        expect(product.slug).toBe(`remera-test-${suffix}`);
        expect(product.status).toBe("draft");

        // 2) Agregar variante SKU TEST-M a 29.90 (2990 centavos)
        const variant = await upsertVariant(db, {
          productId: product.id,
          sku: `TEST-M-${suffix}`,
          title: "Remera Test - M",
          priceCents: 2990,
        });
        expect(variant.sku).toBe(`TEST-M-${suffix}`);
        expect(variant.price_cents).toBe(2990);

        // 3) Ajustar stock +5
        const stockResult = await adjustVariantStock(db, {
          variantId: variant.id,
          delta: 5,
          adminId,
          note: "Stock inicial",
        });
        expect(stockResult.stockOnHand).toBe(5);

        // 4) Publicarlo y verificar que aparece en productos activos (/shop)
        await setProductStatus(db, {
          productId: product.id,
          status: "active",
        });

        const activeShopProducts = await tx<
          { id: string; title: string; slug: string; stock_available: number }[]
        >`
          select p.id, p.title, p.slug, i.stock_available
          from products p
          inner join variants v on v.product_id = p.id
          left join inventory i on i.variant_id = v.id
          where p.status = 'active' and p.id = ${product.id}
        `;
        expect(activeShopProducts).toHaveLength(1);
        expect(activeShopProducts[0].title).toBe("Remera Test");
        expect(activeShopProducts[0].stock_available).toBe(5);

        // 5) Archivarlo y verificar que desaparece de /shop
        await setProductStatus(db, {
          productId: product.id,
          status: "archived",
        });

        const archivedShopProducts = await tx<{ id: string }[]>`
          select p.id
          from products p
          where p.status = 'active' and p.id = ${product.id}
        `;
        expect(archivedShopProducts).toHaveLength(0);
      }));
  },
);
