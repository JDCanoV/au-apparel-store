import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, inArray } from "drizzle-orm";

import * as schema from "../../src/lib/db/schema";
import { CatalogError, createProduct, setProductStatus } from "../../src/lib/admin-catalog";
import { createFullProduct } from "../../src/lib/admin-product-new";
import {
  addColorToProduct,
  addSizeToColoredProduct,
  archiveColor,
  createProductWithColors,
  getProductColorData,
  missingColorImages,
  setImageColor,
  updateColor,
} from "../../src/lib/product-colors";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "product colors domain (integration)"
    : "product colors domain (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    it("crea producto con 2 colores x 3 tallas (6 variantes, precios por color, stock por adjust_stock, títulos 'Color / talla', opciones y valores con hex)", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const result = await createProductWithColors(db, {
          title: "Vestido Floral Color Test",
          sizes: ["S", "M", "L"],
          colors: [
            {
              name: "Arena",
              hex: "#d2b48c",
              priceCents: 4995,
              compareAtPriceCents: 5995,
              stockBySize: { S: 5, M: 10, L: 0 },
            },
            {
              name: "Vino",
              hex: "722f37",
              priceCents: 5495,
              compareAtPriceCents: 6495,
              stockBySize: { S: 2, M: 0, L: 8 },
            },
          ],
          status: "active",
          adminId,
        });

        // 1. Producto y slug
        expect(result.product.title).toBe("Vestido Floral Color Test");
        expect(result.product.slug).toBe("vestido-floral-color-test");
        expect(result.product.status).toBe("active");

        // 2. Opciones registradas en orden: Color (0), Size (1)
        const options = await db
          .select()
          .from(schema.productOptions)
          .where(eq(schema.productOptions.product_id, result.product.id))
          .orderBy(schema.productOptions.position);

        expect(options).toHaveLength(2);
        expect(options[0].name).toBe("Color");
        expect(options[0].position).toBe(0);
        expect(options[1].name).toBe("Size");
        expect(options[1].position).toBe(1);

        // 3. Valores de Color con swatch_hex en mayúsculas
        const colorOptionValues = await db
          .select()
          .from(schema.productOptionValues)
          .where(eq(schema.productOptionValues.option_id, options[0].id))
          .orderBy(schema.productOptionValues.position);

        expect(colorOptionValues).toHaveLength(2);
        expect(colorOptionValues[0].value).toBe("Arena");
        expect(colorOptionValues[0].swatch_hex).toBe("#D2B48C");
        expect(colorOptionValues[1].value).toBe("Vino");
        expect(colorOptionValues[1].swatch_hex).toBe("#722F37");

        expect(result.colorValueIds["Arena"]).toBe(colorOptionValues[0].id);
        expect(result.colorValueIds["Vino"]).toBe(colorOptionValues[1].id);

        // 4. Valores de Size
        const sizeOptionValues = await db
          .select()
          .from(schema.productOptionValues)
          .where(eq(schema.productOptionValues.option_id, options[1].id))
          .orderBy(schema.productOptionValues.position);

        expect(sizeOptionValues).toHaveLength(3);
        expect(sizeOptionValues.map((s) => s.value)).toEqual(["S", "M", "L"]);

        // 5. 6 Variantes creadas con formato "Color / Talla" y precios del color
        const productVariants = await db
          .select()
          .from(schema.variants)
          .where(eq(schema.variants.product_id, result.product.id))
          .orderBy(schema.variants.position);

        expect(productVariants).toHaveLength(6);

        const arenaS = productVariants.find((v) => v.title === "Arena / S")!;
        const arenaM = productVariants.find((v) => v.title === "Arena / M")!;
        const arenaL = productVariants.find((v) => v.title === "Arena / L")!;
        const vinoS = productVariants.find((v) => v.title === "Vino / S")!;
        const vinoM = productVariants.find((v) => v.title === "Vino / M")!;
        const vinoL = productVariants.find((v) => v.title === "Vino / L")!;

        expect(arenaS).toBeDefined();
        expect(arenaS.price_cents).toBe(4995);
        expect(arenaS.compare_at_price_cents).toBe(5995);

        expect(vinoS).toBeDefined();
        expect(vinoS.price_cents).toBe(5495);
        expect(vinoS.compare_at_price_cents).toBe(6495);

        // SKUs únicos
        const skus = new Set(productVariants.map((v) => v.sku));
        expect(skus.size).toBe(6);

        // 6. Inventario y movimientos con adjust_stock
        const invArenaS = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, arenaS.id));
        expect(invArenaS[0].stock_on_hand).toBe(5);
        expect(invArenaS[0].stock_available).toBe(5);

        const movArenaS = await db
          .select()
          .from(schema.inventoryMovements)
          .where(eq(schema.inventoryMovements.variant_id, arenaS.id));
        expect(movArenaS).toHaveLength(1);
        expect(movArenaS[0].delta).toBe(5);
        expect(movArenaS[0].reason).toBe("restock");
        expect(movArenaS[0].created_by).toBe(adminId);

        const invArenaL = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, arenaL.id));
        expect(invArenaL[0].stock_on_hand).toBe(0);

        const movArenaL = await db
          .select()
          .from(schema.inventoryMovements)
          .where(eq(schema.inventoryMovements.variant_id, arenaL.id));
        expect(movArenaL).toHaveLength(0); // Cantidad 0 no genera movimiento
      }));

    it("valida hex inválido, color repetido, talla repetida y producto sin colores", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        // Sin colores
        await expect(
          createProductWithColors(db, {
            title: "Producto Inválido 1",
            sizes: ["S"],
            colors: [],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);

        // Sin tallas
        await expect(
          createProductWithColors(db, {
            title: "Producto Inválido 2",
            sizes: [],
            colors: [{ name: "Azul", hex: "#0000FF", priceCents: 1000, stockBySize: {} }],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);

        // Hex inválido
        await expect(
          createProductWithColors(db, {
            title: "Producto Inválido 3",
            sizes: ["S"],
            colors: [{ name: "Azul", hex: "invalido", priceCents: 1000, stockBySize: { S: 1 } }],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);

        // Colores repetidos (case-insensitive)
        await expect(
          createProductWithColors(db, {
            title: "Producto Inválido 4",
            sizes: ["S"],
            colors: [
              { name: "Rojo", hex: "#FF0000", priceCents: 1000, stockBySize: { S: 1 } },
              { name: "rojo", hex: "#CC0000", priceCents: 1000, stockBySize: { S: 1 } },
            ],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);

        // Tallas repetidas (case-insensitive)
        await expect(
          createProductWithColors(db, {
            title: "Producto Inválido 5",
            sizes: ["M", "m"],
            colors: [{ name: "Verde", hex: "#00FF00", priceCents: 1000, stockBySize: { M: 1 } }],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);

        // Precio de comparación menor o igual
        await expect(
          createProductWithColors(db, {
            title: "Producto Inválido 6",
            sizes: ["S"],
            colors: [{ name: "Azul", hex: "#0000FF", priceCents: 1000, compareAtPriceCents: 900, stockBySize: { S: 1 } }],
            adminId,
          }),
        ).rejects.toThrowError(CatalogError);
      }));

    it("addColorToProduct en producto con colores agrega variantes para todas las tallas activas", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const created = await createProductWithColors(db, {
          title: "Camisa Lino",
          sizes: ["S", "M"],
          colors: [
            {
              name: "Blanco",
              hex: "#FFFFFF",
              priceCents: 4000,
              stockBySize: { S: 3, M: 3 },
            },
          ],
          adminId,
        });

        const addResult = await addColorToProduct(db, {
          productId: created.product.id,
          name: "Azul",
          hex: "#0000FF",
          priceCents: 4500,
          compareAtPriceCents: 5500,
          stockBySize: { S: 4, M: 2 },
          adminId,
        });

        expect(addResult.colorValueId).toBeDefined();
        expect(addResult.variants).toHaveLength(2);
        expect(addResult.variants.map((v) => v.title)).toEqual(["Azul / S", "Azul / M"]);
        expect(addResult.variants[0].price_cents).toBe(4500);

        // Inventario del nuevo color ajustado
        const invS = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, addResult.variants[0].id));
        expect(invS[0].stock_on_hand).toBe(4);
      }));

    it("conversión de producto viejo (sin opción Color): exige existingVariantsColor, preserva stock y precios, y falla si no se provee", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        // Producto viejo creado solo con tallas (createFullProduct)
        const oldProduct = await createFullProduct(db, {
          title: "Pantalón Denim Clásico",
          priceCents: 7990,
          compareAtPriceCents: 9990,
          sizes: [
            { size: "28", quantity: 5 },
            { size: "30", quantity: 8 },
          ],
          adminId,
        });

        // 1. Falla sin existingVariantsColor
        await expect(
          addColorToProduct(db, {
            productId: oldProduct.product.id,
            name: "Negro",
            hex: "#000000",
            priceCents: 8500,
            stockBySize: { "28": 3, "30": 3 },
            adminId,
          }),
        ).rejects.toMatchObject({ code: "EXISTING_COLOR_REQUIRED" });

        // 2. Con existingVariantsColor convierte las variantes existentes y añade el nuevo color
        const convertResult = await addColorToProduct(db, {
          productId: oldProduct.product.id,
          name: "Negro",
          hex: "#000000",
          priceCents: 8500,
          stockBySize: { "28": 3, "30": 3 },
          adminId,
          existingVariantsColor: {
            name: "Azul Clásico",
            hex: "#1E3F66",
          },
        });

        expect(convertResult.variants).toHaveLength(2);

        // Verificar que las variantes viejas se renombraron y mantuvieron precio y stock
        const allVariants = await db
          .select()
          .from(schema.variants)
          .where(eq(schema.variants.product_id, oldProduct.product.id))
          .orderBy(schema.variants.position);

        expect(allVariants).toHaveLength(4);

        const oldV28 = allVariants.find((v) => v.id === oldProduct.variants[0].id)!;
        expect(oldV28.title).toBe("Azul Clásico / 28");
        expect(oldV28.price_cents).toBe(7990); // Precio intacto

        const invOld28 = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, oldV28.id));
        expect(invOld28[0].stock_on_hand).toBe(5); // Stock intacto

        // Las nuevas variantes de Negro
        const newV28 = allVariants.find((v) => v.title === "Negro / 28")!;
        expect(newV28.price_cents).toBe(8500);

        const invNew28 = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, newV28.id));
        expect(invNew28[0].stock_on_hand).toBe(3);
      }));

    it("conversión de producto viejo (sin opción Color): permite convertir SOLO con existingVariantsColor sin agregar un segundo color", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const oldProduct = await createFullProduct(db, {
          title: "Top Básico Tirantes",
          priceCents: 3500,
          compareAtPriceCents: 4500,
          sizes: [
            { size: "S", quantity: 6 },
            { size: "M", quantity: 9 },
          ],
          adminId,
        });

        const convertResult = await addColorToProduct(db, {
          productId: oldProduct.product.id,
          adminId,
          existingVariantsColor: {
            name: "Crudo",
            hex: "#F5F2EB",
          },
        });

        expect(convertResult.colorValueId).toBeDefined();

        const colorData = await getProductColorData(db, oldProduct.product.id);
        expect(colorData.colors).toHaveLength(1);
        expect(colorData.colors[0].name).toBe("Crudo");
        expect(colorData.colors[0].variants).toHaveLength(2);
        expect(colorData.colors[0].variants[0].stockOnHand).toBe(6);
        expect(colorData.colors[0].variants[1].stockOnHand).toBe(9);
      }));

    it("addSizeToColoredProduct crea una variante por cada color activo con el precio de ese color", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const created = await createProductWithColors(db, {
          title: "Sudadera Capucha",
          sizes: ["S"],
          colors: [
            { name: "Negro", hex: "#000000", priceCents: 5000, stockBySize: { S: 2 } },
            { name: "Gris", hex: "#808080", priceCents: 4500, stockBySize: { S: 4 } },
          ],
          adminId,
        });

        const blackId = created.colorValueIds["Negro"];
        const grayId = created.colorValueIds["Gris"];

        const addSizeResult = await addSizeToColoredProduct(db, {
          productId: created.product.id,
          size: "XL",
          stockByColor: {
            [blackId]: 10,
            [grayId]: 7,
          },
          adminId,
        });

        expect(addSizeResult.variants).toHaveLength(2);
        const blackXl = addSizeResult.variants.find((v) => v.title === "Negro / XL")!;
        const grayXl = addSizeResult.variants.find((v) => v.title === "Gris / XL")!;

        expect(blackXl.price_cents).toBe(5000);
        expect(grayXl.price_cents).toBe(4500);

        const invBlackXl = await db
          .select()
          .from(schema.inventory)
          .where(eq(schema.inventory.variant_id, blackXl.id));
        expect(invBlackXl[0].stock_on_hand).toBe(10);
      }));

    it("updateColor renombra títulos de variantes y actualiza precio de todas las variantes del color", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const created = await createProductWithColors(db, {
          title: "Polo Piqué",
          sizes: ["S", "M"],
          colors: [
            { name: "Rosa", hex: "#FFC0CB", priceCents: 3000, compareAtPriceCents: 4000, stockBySize: { S: 1, M: 1 } },
          ],
          adminId,
        });

        const pinkId = created.colorValueIds["Rosa"];

        // Actualizar nombre a "Fucsia", nuevo hex y nuevo precio
        await updateColor(db, {
          colorValueId: pinkId,
          name: "Fucsia",
          hex: "#FF00FF",
          priceCents: 3500,
          compareAtPriceCents: 4500,
        });

        // Variantes actualizadas
        const vars = await db
          .select()
          .from(schema.variants)
          .where(eq(schema.variants.product_id, created.product.id));

        expect(vars.map((v) => v.title).sort()).toEqual(["Fucsia / M", "Fucsia / S"]);
        expect(vars[0].price_cents).toBe(3500);
        expect(vars[0].compare_at_price_cents).toBe(4500);
        expect(vars[1].price_cents).toBe(3500);

        // Opción de valor actualizada
        const [optVal] = await db
          .select()
          .from(schema.productOptionValues)
          .where(eq(schema.productOptionValues.id, pinkId));
        expect(optVal.value).toBe("Fucsia");
        expect(optVal.swatch_hex).toBe("#FF00FF");
      }));

    it("archiveColor archiva variantes pero no borra registros", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const created = await createProductWithColors(db, {
          title: "Camiseta Básica",
          sizes: ["M"],
          colors: [
            { name: "Azul", hex: "#0000FF", priceCents: 2000, stockBySize: { M: 5 } },
            { name: "Verde", hex: "#00FF00", priceCents: 2000, stockBySize: { M: 5 } },
          ],
          adminId,
        });

        const blueId = created.colorValueIds["Azul"];
        await archiveColor(db, { colorValueId: blueId });

        const allVars = await db
          .select()
          .from(schema.variants)
          .where(eq(schema.variants.product_id, created.product.id));

        expect(allVars).toHaveLength(2); // Ambas filas persisten en DB
        const blueVar = allVars.find((v) => v.title === "Azul / M")!;
        const greenVar = allVars.find((v) => v.title === "Verde / M")!;

        expect(blueVar.status).toBe("archived");
        expect(greenVar.status).toBe("active");
      }));

    it("setImageColor vincula imagen a color y rechaza si pertenecen a distintos productos", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const prodA = await createProductWithColors(db, {
          title: "Producto A",
          sizes: ["U"],
          colors: [{ name: "Rojo", hex: "#FF0000", priceCents: 1000, stockBySize: { U: 1 } }],
          adminId,
        });

        const prodB = await createProductWithColors(db, {
          title: "Producto B",
          sizes: ["U"],
          colors: [{ name: "Azul", hex: "#0000FF", priceCents: 1000, stockBySize: { U: 1 } }],
          adminId,
        });

        // Insertar imagen en producto A
        const [imgA] = await db
          .insert(schema.productImages)
          .values({
            product_id: prodA.product.id,
            storage_path: "prod-a/test.jpg",
          })
          .returning();

        // Error si se vincula con color de producto B
        await expect(
          setImageColor(db, {
            imageId: imgA.id,
            colorValueId: prodB.colorValueIds["Azul"],
          }),
        ).rejects.toMatchObject({ code: "IMAGE_COLOR_MISMATCH" });

        // Éxito con color de producto A
        const updatedImg = await setImageColor(db, {
          imageId: imgA.id,
          colorValueId: prodA.colorValueIds["Rojo"],
        });
        expect(updatedImg.color_value_id).toBe(prodA.colorValueIds["Rojo"]);

        // Desasignar imagen pasando null
        const clearedImg = await setImageColor(db, {
          imageId: imgA.id,
          colorValueId: null,
        });
        expect(clearedImg.color_value_id).toBeNull();
      }));

    it("publicar sin foto por color falla con COLOR_IMAGE_REQUIRED y con foto se publica con éxito", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        // Crear producto en draft con 2 colores
        const created = await createProductWithColors(db, {
          title: "Chaqueta Cuero",
          sizes: ["M"],
          colors: [
            { name: "Negro", hex: "#000000", priceCents: 12000, stockBySize: { M: 2 } },
            { name: "Marrón", hex: "#8B4513", priceCents: 12000, stockBySize: { M: 2 } },
          ],
          status: "draft",
          adminId,
        });

        // missingColorImages lista ambos
        const missingBefore = await missingColorImages(db, created.product.id);
        expect(missingBefore.sort()).toEqual(["Marrón", "Negro"]);

        // Intentar publicar sin fotos -> falla
        await expect(
          setProductStatus(db, {
            productId: created.product.id,
            status: "active",
          }),
        ).rejects.toMatchObject({ code: "COLOR_IMAGE_REQUIRED" });

        // Subir foto para "Negro"
        await db.insert(schema.productImages).values({
          product_id: created.product.id,
          storage_path: "chaqueta/negro.jpg",
          color_value_id: created.colorValueIds["Negro"],
        });

        // Falta solo "Marrón"
        const missingPartial = await missingColorImages(db, created.product.id);
        expect(missingPartial).toEqual(["Marrón"]);

        await expect(
          setProductStatus(db, {
            productId: created.product.id,
            status: "active",
          }),
        ).rejects.toMatchObject({ code: "COLOR_IMAGE_REQUIRED" });

        // Subir foto para "Marrón"
        await db.insert(schema.productImages).values({
          product_id: created.product.id,
          storage_path: "chaqueta/marron.jpg",
          color_value_id: created.colorValueIds["Marrón"],
        });

        expect(await missingColorImages(db, created.product.id)).toEqual([]);

        // Ahora se publica exitosamente
        const published = await setProductStatus(db, {
          productId: created.product.id,
          status: "active",
        });
        expect(published.status).toBe("active");
        expect(published.published_at).not.toBeNull();
      }));

    it("productos sin colores se publican como antes sin requerir fotos", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        const prod = await createProduct(db, {
          title: "Bufanda Lisa Simple",
          status: "draft",
        });

        const published = await setProductStatus(db, {
          productId: prod.id,
          status: "active",
        });

        expect(published.status).toBe("active");
        expect(published.published_at).not.toBeNull();
      }));

    it("getProductColorData retorna colores ordenados, tallas e imágenes sin color sin N+1", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);

        const created = await createProductWithColors(db, {
          title: "Blusa Seda",
          sizes: ["S", "M", "L"],
          colors: [
            { name: "Blanco", hex: "#FFFFFF", priceCents: 6000, compareAtPriceCents: 7500, stockBySize: { S: 3, M: 5, L: 0 } },
            { name: "Lavanda", hex: "#E6E6FA", priceCents: 6500, stockBySize: { S: 1, M: 2, L: 3 } },
          ],
          adminId,
        });

        // Insertar imagen para Blanco
        const [imgWhite] = await db
          .insert(schema.productImages)
          .values({
            product_id: created.product.id,
            storage_path: "blusa/blanco.jpg",
            color_value_id: created.colorValueIds["Blanco"],
            position: 0,
          })
          .returning();

        // Insertar imagen general (sin color asignado)
        const [imgGeneral] = await db
          .insert(schema.productImages)
          .values({
            product_id: created.product.id,
            storage_path: "blusa/lookbook.jpg",
            color_value_id: null,
            position: 1,
          })
          .returning();

        const colorData = await getProductColorData(db, created.product.id);

        expect(colorData.sizes).toEqual(["S", "M", "L"]);
        expect(colorData.colors).toHaveLength(2);

        const white = colorData.colors[0];
        expect(white.name).toBe("Blanco");
        expect(white.hex).toBe("#FFFFFF");
        expect(white.priceCents).toBe(6000);
        expect(white.compareAtPriceCents).toBe(7500);
        expect(white.imageIds).toEqual([imgWhite.id]);
        expect(white.variants).toHaveLength(3);
        expect(white.variants[0].size).toBe("S");
        expect(white.variants[0].stockAvailable).toBe(3);

        const lavender = colorData.colors[1];
        expect(lavender.name).toBe("Lavanda");
        expect(lavender.hex).toBe("#E6E6FA");
        expect(lavender.priceCents).toBe(6500);
        expect(lavender.imageIds).toHaveLength(0);

        expect(colorData.unassignedImageIds).toEqual([imgGeneral.id]);
      }));
  },
);
