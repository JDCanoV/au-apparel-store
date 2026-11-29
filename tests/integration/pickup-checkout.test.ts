import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";

import * as schema from "../../src/lib/db/schema";
import { placeCheckoutOrder } from "../../src/lib/checkout";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;
const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "pickup checkout integration"
    : "pickup checkout integration (skipped: set DATABASE_URL)",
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
        insert into products (slug, title) values (${"pickup-prod-" + tag}, 'Pickup Test Product')
        returning id`;
      const [variant] = await tx<{ id: string }[]>`
        insert into variants (product_id, sku, title, price_cents)
        values (${product.id}, ${"PICKUP-SKU-" + tag}, 'Standard', ${priceCents})
        returning id`;
      await tx`insert into inventory (variant_id, stock_on_hand) values (${variant.id}, ${onHand})`;
      return { variantId: variant.id, priceCents };
    }

    async function getShippingZone(tx: Tx) {
      const [zone] = await tx<
        Array<{ id: string; standard_cents: number; express_cents: number | null }>
      >`
        select id, standard_cents, express_cents
          from shipping_zones
         where is_active = true
         order by position asc
         limit 1`;
      return zone;
    }

    it("pickup order saves shipping_method 'pickup', shipping_total_cents 0, no order_addresses row, and reserves stock", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 5, 4995);

        const result = await placeCheckoutOrder(
          {
            input: {
              delivery_method: "pickup",
              customer_name: "Pickup Buyer",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity: 1,
                unitPriceCents: priceCents,
                productTitle: "Pickup Test Product",
                variantTitle: "Standard",
                sku: "PICKUP-SKU",
              },
            ],
          },
          db,
        );

        expect(result.grandTotalCents).toBe(4995);

        const [savedOrder] = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, result.orderId));
        expect(savedOrder.shipping_method).toBe("pickup");
        expect(savedOrder.shipping_total_cents).toBe(0);
        expect(savedOrder.shipping_zone_id).toBeNull();
        expect(savedOrder.customer_name).toBe("Pickup Buyer");
        expect(savedOrder.phone).toBe("+61412345678");

        const addresses = await db
          .select()
          .from(schema.orderAddresses)
          .where(eq(schema.orderAddresses.order_id, result.orderId));
        expect(addresses).toHaveLength(0);

        const [stock] = await tx<{ stock_on_hand: number; stock_reserved: number }[]>`
          select stock_on_hand, stock_reserved from inventory where variant_id = ${variantId}`;
        expect(stock).toEqual({ stock_on_hand: 5, stock_reserved: 1 });
      }));

    it("shipping order remains unchanged with standard shipping, order_addresses row, and reserved stock", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 5, 4995);

        const result = await placeCheckoutOrder(
          {
            input: {
              delivery_method: "shipping",
              customer_name: "Shipping Buyer",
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
                productTitle: "Pickup Test Product",
                variantTitle: "Standard",
                sku: "SHIP-SKU",
              },
            ],
            shippingZone: zone,
          },
          db,
        );

        expect(result.grandTotalCents).toBe(priceCents + zone.standard_cents);

        const [savedOrder] = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, result.orderId));
        expect(savedOrder.shipping_method).toBe("standard");
        expect(savedOrder.shipping_total_cents).toBe(zone.standard_cents);
        expect(savedOrder.shipping_zone_id).toBe(zone.id);

        const addresses = await db
          .select()
          .from(schema.orderAddresses)
          .where(eq(schema.orderAddresses.order_id, result.orderId));
        expect(addresses).toHaveLength(1);
        expect(addresses[0].line1).toBe("42 Pitt St");

        const [stock] = await tx<{ stock_on_hand: number; stock_reserved: number }[]>`
          select stock_on_hand, stock_reserved from inventory where variant_id = ${variantId}`;
        expect(stock).toEqual({ stock_on_hand: 5, stock_reserved: 1 });
      }));
  },
);
