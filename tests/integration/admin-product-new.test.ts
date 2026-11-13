import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";

import * as schema from "../../src/lib/db/schema";
import {
  createFullProduct,
  buildCandidateSku,
  generateBaseSkuPrefix,
  normalizeSize,
} from "../../src/lib/admin-product-new";
import { CatalogError } from "../../src/lib/admin-catalog";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "admin full product creation (integration)"
    : "admin full product creation (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    it("crea producto con 2 tallas y stock inicial -> existen variantes, inventory.stock_on_hand correcto, movimiento de stock registrado, SKUs unicos al crear dos productos con el mismo nombre", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        // 1. Crear producto con 2 tallas: S=3, M=0
        const result1 = await createFullProduct(db, {
          title: "Falda Floral Test",
          priceCents: 4995,
          compareAtPriceCents: 5995,
          sizes: [
            { size: "S", quantity: 3 },
            { size: "M", quantity: 0 },
          ],
          status: "active",
          adminId,
        });

        expect(result1.product.title).toBe("Falda Floral Test");
        expect(result1.product.slug).toBe("falda-floral-test");
        expect(result1.product.status).toBe("active");
        expect(result1.variants).toHaveLength(2);

        const [variantS, variantM] = result1.variants;
        expect(variantS.title).toBe("S");
        expect(variantS.position).toBe(0);
        expect(variantS.price_cents).toBe(4995);
        expect(variantS.compare_at_price_cents).toBe(5995);
        expect(variantS.sku).toBe("FALDAFLORALTEST-S");

        expect(variantM.title).toBe("M");
        expect(variantM.position).toBe(1);
        expect(variantM.sku).toBe("FALDAFLORALTEST-M");

        // Verificar inventario para ambas variantes
        const invS = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, variantS.id));
        expect(invS).toHaveLength(1);
        expect(invS[0].stock_on_hand).toBe(3);
        expect(invS[0].stock_available).toBe(3);

        const invM = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, variantM.id));
        expect(invM).toHaveLength(1);
        expect(invM[0].stock_on_hand).toBe(0);
        expect(invM[0].stock_available).toBe(0);

        // Movimientos de stock registrados: S tiene 'restock' de delta 3, M no tiene movimientos
        const movementsS = await db
          .select()
          .from(schema.inventoryMovements)
          .where(eq(schema.inventoryMovements.variant_id, variantS.id));
        expect(movementsS).toHaveLength(1);
        expect(movementsS[0].delta).toBe(3);
        expect(movementsS[0].reason).toBe("restock");
        expect(movementsS[0].reference_type).toBe("manual");
        expect(movementsS[0].created_by).toBe(adminId);

        const movementsM = await db
          .select()
          .from(schema.inventoryMovements)
          .where(eq(schema.inventoryMovements.variant_id, variantM.id));
        expect(movementsM).toHaveLength(0);

        // 2. Crear un segundo producto con exactamente el MISMO nombre
        const result2 = await createFullProduct(db, {
          title: "Falda Floral Test",
          priceCents: 4995,
          sizes: [
            { size: "S", quantity: 1 },
            { size: "M", quantity: 2 },
          ],
          status: "active",
          adminId,
        });

        expect(result2.product.id).not.toBe(result1.product.id);
        expect(result2.product.slug).toBe("falda-floral-test-2");

        const allSkus = [
          ...result1.variants.map((v) => v.sku),
          ...result2.variants.map((v) => v.sku),
        ];
        const uniqueSkus = new Set(allSkus);
        expect(uniqueSkus.size).toBe(4);
      }));

    it("asigna categorias correctamente", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const [cat] = await db
          .select({ id: schema.categories.id })
          .from(schema.categories)
          .limit(1);

        if (!cat) return;

        const result = await createFullProduct(db, {
          title: "Top Casual",
          priceCents: 2990,
          sizes: [{ size: "Talla única", quantity: 5 }],
          categoryIds: [cat.id],
          adminId,
        });

        const assigned = await db
          .select()
          .from(schema.productCategories)
          .where(eq(schema.productCategories.product_id, result.product.id));

        expect(assigned).toHaveLength(1);
        expect(assigned[0].category_id).toBe(cat.id);
      }));

    it("rechaza precio de comparacion menor o igual al precio", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        await expect(
          createFullProduct(db, {
            title: "Producto Rebajado Invalido",
            priceCents: 5000,
            compareAtPriceCents: 4000, // Menor que 5000
            sizes: [{ size: "U", quantity: 1 }],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);

        await expect(
          createFullProduct(db, {
            title: "Producto Rebajado Invalido 2",
            priceCents: 5000,
            compareAtPriceCents: 5000, // Igual que 5000
            sizes: [{ size: "U", quantity: 1 }],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);
      }));

    it("rechaza tallas duplicadas", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        await expect(
          createFullProduct(db, {
            title: "Producto Tallas Repetidas",
            priceCents: 2000,
            sizes: [
              { size: "S", quantity: 1 },
              { size: "s", quantity: 2 },
            ],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);
      }));
  },
);
