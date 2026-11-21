import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";

import * as schema from "../../src/lib/db/schema";
import { CatalogError } from "../../src/lib/admin-catalog";
import { createFullProductWithColorsDomain } from "../../src/lib/admin-product-colors";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "admin full product with colors domain (integration)"
    : "admin full product with colors domain (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    it("crea 2 colores x 2 tallas con imagenes simuladas para cada color y publica exitosamente", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const result = await createFullProductWithColorsDomain(db as any, {
          title: "Blusa Prueba Colores",
          sizes: ["S", "M"],
          colors: [
            {
              name: "Arena",
              hex: "#D2B48C",
              priceCents: 4995,
              compareAtPriceCents: null,
              stockBySize: { S: 5, M: 8 },
            },
            {
              name: "Vino",
              hex: "#722F37",
              priceCents: 5495,
              compareAtPriceCents: 6495,
              stockBySize: { S: 2, M: 4 },
            },
          ],
          uploadImages: async (_productId, _colorValueIds) => [
            {
              colorName: "Arena",
              storagePath: "test-prod/arena-1.jpg",
              position: 0,
            },
            {
              colorName: "Vino",
              storagePath: "test-prod/vino-1.jpg",
              position: 1,
            },
          ],
          status: "active",
          adminId,
        });

        // 1. Producto publicado correctamente
        expect(result.product.status).toBe("active");
        expect(result.missingColors).toHaveLength(0);
        expect(result.warning).toBeUndefined();

        // 2. Comprobar que existen 4 variantes con los precios y títulos respectivos
        const createdVariants = await db
          .select()
          .from(schema.variants)
          .where(eq(schema.variants.product_id, result.product.id));
        expect(createdVariants).toHaveLength(4);

        const arenaS = createdVariants.find((v) => v.title === "Arena / S");
        const arenaM = createdVariants.find((v) => v.title === "Arena / M");
        const vinoS = createdVariants.find((v) => v.title === "Vino / S");
        const vinoM = createdVariants.find((v) => v.title === "Vino / M");

        expect(arenaS).toBeDefined();
        expect(arenaS!.price_cents).toBe(4995);
        expect(arenaS!.compare_at_price_cents).toBeNull();

        expect(arenaM).toBeDefined();
        expect(arenaM!.price_cents).toBe(4995);

        expect(vinoS).toBeDefined();
        expect(vinoS!.price_cents).toBe(5495);
        expect(vinoS!.compare_at_price_cents).toBe(6495);

        expect(vinoM).toBeDefined();
        expect(vinoM!.price_cents).toBe(5495);

        // 3. Comprobar que las imágenes se insertaron con el color_value_id correspondiente
        const images = await db
          .select()
          .from(schema.productImages)
          .where(eq(schema.productImages.product_id, result.product.id));
        expect(images).toHaveLength(2);

        const arenaImg = images.find((img) => img.storage_path === "test-prod/arena-1.jpg");
        const vinoImg = images.find((img) => img.storage_path === "test-prod/vino-1.jpg");

        expect(arenaImg?.color_value_id).toBe(result.colorValueIds["Arena"]);
        expect(vinoImg?.color_value_id).toBe(result.colorValueIds["Vino"]);
      }));

    it("sin foto de un color queda en borrador y notifica los colores sin foto", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const result = await createFullProductWithColorsDomain(db as any, {
          title: "Blusa Sin Foto Color",
          sizes: ["S", "M"],
          colors: [
            {
              name: "Arena",
              hex: "#D2B48C",
              priceCents: 4995,
              stockBySize: { S: 5, M: 8 },
            },
            {
              name: "Vino",
              hex: "#722F37",
              priceCents: 5495,
              stockBySize: { S: 2, M: 4 },
            },
          ],
          uploadImages: async (_productId, _colorValueIds) => [
            // Solo Arena tiene imagen simulada, Vino no tiene
            {
              colorName: "Arena",
              storagePath: "test-prod/arena-only.jpg",
              position: 0,
            },
          ],
          status: "active",
          adminId,
        });

        // El producto debe quedar en 'draft'
        expect(result.product.status).toBe("draft");
        expect(result.missingColors).toEqual(["Vino"]);
        expect(result.warning).toBe("MISSING_COLOR_IMAGES");

        // En la base de datos el producto efectivamente debe estar en borrador
        const [savedProduct] = await db
          .select()
          .from(schema.products)
          .where(eq(schema.products.id, result.product.id));
        expect(savedProduct.status).toBe("draft");
      }));

    it("falla si hay colores con nombres repetidos", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        await expect(
          createFullProductWithColorsDomain(db as any, {
            title: "Producto Color Repetido",
            sizes: ["S"],
            colors: [
              {
                name: "Arena",
                hex: "#D2B48C",
                priceCents: 4995,
                stockBySize: { S: 5 },
              },
              {
                name: "arena", // repetido case-insensitive
                hex: "#FFFFFF",
                priceCents: 4995,
                stockBySize: { S: 5 },
              },
            ],
            status: "draft",
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);
      }));

    it("falla si el hex del color es invalido", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        await expect(
          createFullProductWithColorsDomain(db as any, {
            title: "Producto Hex Invalido",
            sizes: ["S"],
            colors: [
              {
                name: "Arena",
                hex: "color-no-valido",
                priceCents: 4995,
                stockBySize: { S: 5 },
              },
            ],
            status: "draft",
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);
      }));
  },
);
