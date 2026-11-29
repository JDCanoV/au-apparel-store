/**
 * Seed de desarrollo: un producto con 3 tallas × 2 colores (6 variantes).
 * Ejecutar:  npm run db:seed
 * (requiere DATABASE_URL en .env.local y la migración aplicada)
 */
import { eq, sql } from "drizzle-orm";

import { getDb } from "../src/lib/db";
import {
  categories,
  inventory,
  productCategories,
  productOptionValues,
  productOptions,
  products,
  storeSettings,
  variantOptionValues,
  variants,
} from "../src/lib/db/schema";

async function main() {
  const db = getDb();

  // Datos legales y de transferencia bancaria de prueba
  const defaultPickupAddress = "12 Example St, Sydney NSW 2000 — Mon–Fri 10am–5pm";

  await db
    .insert(storeSettings)
    .values({
      id: true,
      legal_name: "AU Apparel Pty Ltd",
      abn: "12345678901",
      acn: "123456789",
      support_email: "hola@auapparel.com.au",
      bank_account_name: "AU Apparel Test",
      bank_bsb: "062000",
      bank_account_number: "12345678",
      bank_payid: "tienda@example.com",
      bank_transfer_instructions:
        "Por favor realizar la transferencia bancaria con el número de pedido como referencia.",
      whatsapp_number: "+61400000000",
      pickup_address: defaultPickupAddress,
    })
    .onConflictDoUpdate({
      target: storeSettings.id,
      set: {
        bank_account_name: sql`coalesce(${storeSettings.bank_account_name}, 'AU Apparel Test')`,
        bank_bsb: sql`coalesce(${storeSettings.bank_bsb}, '062000')`,
        bank_account_number: sql`coalesce(${storeSettings.bank_account_number}, '12345678')`,
        bank_payid: sql`coalesce(${storeSettings.bank_payid}, 'tienda@example.com')`,
        whatsapp_number: sql`coalesce(${storeSettings.whatsapp_number}, '+61400000000')`,
        bank_transfer_instructions: sql`coalesce(${storeSettings.bank_transfer_instructions}, 'Por favor realizar la transferencia bancaria con el número de pedido como referencia.')`,
        pickup_address: sql`coalesce(${storeSettings.pickup_address}, ${defaultPickupAddress})`,
      },
    });

  const slug = "essential-tee";
  const existing = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, slug))
    .limit(1);

  if (existing.length > 0) {
    console.log("Seed ya aplicado (producto '%s' existe). Nada que hacer.", slug);
    return;
  }

  // Las categorias iniciales las crea la migracion 0005.
  const [category] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, "tops-blouses"))
    .limit(1);
  if (!category) {
    throw new Error("Falta la categoria 'tops-blouses': aplica las migraciones antes del seed.");
  }

  const [product] = await db
    .insert(products)
    .values({
      slug,
      title: "Essential Tee",
      vendor: "AU Apparel",
      description: "Remera de algodón peinado 180 gsm. Corte regular unisex.",
      tags: ["tee", "basics"],
      status: "active",
      published_at: new Date(),
    })
    .returning();

  await db
    .insert(productCategories)
    .values({ product_id: product.id, category_id: category.id });

  const [sizeOption] = await db
    .insert(productOptions)
    .values({ product_id: product.id, name: "Size", position: 0 })
    .returning();

  const [colorOption] = await db
    .insert(productOptions)
    .values({ product_id: product.id, name: "Color", position: 1 })
    .returning();

  const sizes = ["S", "M", "L"];
  const colors = [
    { name: "Black", code: "BLK", priceCents: 4995, stock: 12 },
    { name: "White", code: "WHT", priceCents: 4995, stock: 4 },
  ];

  const sizeValues = await db
    .insert(productOptionValues)
    .values(sizes.map((value, index) => ({ option_id: sizeOption.id, value, position: index })))
    .returning();

  for (const color of colors) {
    const [colorValue] = await db
      .insert(productOptionValues)
      .values({ option_id: colorOption.id, value: color.name, position: 0 })
      .returning();

    for (const sizeValue of sizeValues) {
      const [variant] = await db
        .insert(variants)
        .values({
          product_id: product.id,
          sku: `TEE-${sizeValue.value}-${color.code}`,
          title: `${color.name} / ${sizeValue.value}`,
          price_cents: color.priceCents,
          compare_at_price_cents: 6995,
          weight_grams: 180,
          position: sizes.indexOf(sizeValue.value),
        })
        .returning();

      await db.insert(variantOptionValues).values([
        { variant_id: variant.id, option_value_id: sizeValue.id },
        { variant_id: variant.id, option_value_id: colorValue.id },
      ]);

      await db.insert(inventory).values({
        variant_id: variant.id,
        stock_on_hand: color.stock,
        low_stock_threshold: 2,
      });
    }
  }

  console.log("Seed completo: 1 producto, 6 variantes (3 tallas × 2 colores).");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
