import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";

import * as schema from "../../src/lib/db/schema";
import { placeCheckoutOrder } from "../../src/lib/checkout";
import { FREE_SHIPPING_MIN_ITEMS } from "../../src/lib/money";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;
const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "express checkout integration"
    : "express checkout integration (skipped: set DATABASE_URL)",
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

    async function createVariantWithStock(tx: Tx, onHand: number, priceCents = 4995) {
      const tag = crypto.randomUUID();
      const [product] = await tx<{ id: string }[]>`
        insert into products (slug, title) values (${"express-prod-" + tag}, 'Express Test Product')
        returning id`;
      const [variant] = await tx<{ id: string }[]>`
        insert into variants (product_id, sku, title, price_cents)
        values (${product.id}, ${"EXPRESS-SKU-" + tag}, 'Standard', ${priceCents})
        returning id`;
      await tx`insert into inventory (variant_id, stock_on_hand) values (${variant.id}, ${onHand})`;
      return { variantId: variant.id, priceCents };
    }

    async function getAuShippingZone(tx: Tx) {
      const [zone] = await tx<
        Array<{ id: string; standard_cents: number; express_cents: number | null }>
      >`
        select id, standard_cents, express_cents
          from shipping_zones
         where is_active = true
           and 'AU' = any(countries)
         order by position asc
         limit 1`;
      return zone;
    }

    it("express order stores shipping_method 'express' and the zone's express_cents even with 3+ items", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getAuShippingZone(tx);
        expect(zone).toBeDefined();
        expect(zone.express_cents).not.toBeNull();

        const quantity = FREE_SHIPPING_MIN_ITEMS;
        const { variantId, priceCents } = await createVariantWithStock(tx, 10, 4995);

        const result = await placeCheckoutOrder(
          {
            input: {
              delivery_method: "shipping",
              shipping_method: "express",
              customer_name: "Express Buyer",
              line1: "42 Pitt St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2095",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity,
                unitPriceCents: priceCents,
                productTitle: "Express Test Product",
                variantTitle: "Standard",
                sku: "EXPRESS-SKU",
              },
            ],
            shippingZone: zone,
          },
          db,
        );

        expect(result.grandTotalCents).toBe(priceCents * quantity + (zone.express_cents as number));

        const [savedOrder] = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, result.orderId));
        expect(savedOrder.shipping_method).toBe("express");
        expect(savedOrder.shipping_total_cents).toBe(zone.express_cents);
        expect(savedOrder.shipping_zone_id).toBe(zone.id);
      }));

    it("rejects express when the zone has no express_cents", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getAuShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 5, 4995);

        await expect(
          placeCheckoutOrder(
            {
              input: {
                delivery_method: "shipping",
                shipping_method: "express",
                customer_name: "Express Rejected Buyer",
                line1: "42 Pitt St",
                suburb: "Manly",
                city: "Sydney",
                postcode: "2095",
                whatsapp: "+61412345678",
              },
              lines: [
                {
                  variantId,
                  quantity: 1,
                  unitPriceCents: priceCents,
                  productTitle: "Express Test Product",
                  variantTitle: "Standard",
                  sku: "EXPRESS-SKU",
                },
              ],
              shippingZone: {
                id: zone.id,
                standard_cents: zone.standard_cents,
                express_cents: null,
              },
            },
            db,
          ),
        ).rejects.toThrow("EXPRESS_NOT_AVAILABLE");
      }));
  },
);
