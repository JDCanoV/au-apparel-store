import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";

import * as schema from "../../src/lib/db/schema";
import { cancelOrder, confirmBankTransfer } from "../../src/lib/admin-orders";
import { placeCheckoutOrder } from "../../src/lib/checkout";
import { normalizeMobile } from "../../src/lib/whatsapp";
import {
  getGiftCardByCode,
  giftCardAvailableCents,
  issueGiftCard,
} from "../../src/lib/gift-cards";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "gift cards checkout domain integration"
    : "gift cards checkout integration (skipped: set DATABASE_URL)",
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

    async function createVariantWithStock(tx: Tx, onHand: number, priceCents = 5000) {
      const tag = crypto.randomUUID();
      const [product] = await tx<{ id: string }[]>`
        insert into products (slug, title) values (${"test-prod-" + tag}, 'Gift Checkout Test Product')
        returning id`;
      const [variant] = await tx<{ id: string }[]>`
        insert into variants (product_id, sku, title, price_cents)
        values (${product.id}, ${"TEST-SKU-" + tag}, 'Standard', ${priceCents})
        returning id`;
      await tx`insert into inventory (variant_id, stock_on_hand) values (${variant.id}, ${onHand})`;
      return { variantId: variant.id, priceCents };
    }

    async function getShippingZone(tx: Tx) {
      const [zone] = await tx<
        Array<{
          id: string;
          standard_cents: number;
          express_cents: number | null;
        }>
      >`
        select id, standard_cents, express_cents
          from shipping_zones
         where is_active = true
         order by position asc
         limit 1`;
      return zone;
    }

    async function readStock(tx: Tx, variantId: string) {
      const [row] = await tx<{ stock_on_hand: number; stock_reserved: number }[]>`
        select stock_on_hand, stock_reserved from inventory where variant_id = ${variantId}`;
      return row;
    }

    // 1) Parcial: confirmBankTransfer captura y baja el saldo
    it("parcial -> confirmBankTransfer captura y baja el saldo", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);
        const zone = await getShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 10, 5000);

        // Emitir tarjeta de $25 (2500 cents)
        const card = await issueGiftCard(db, {
          amountCents: 2500,
          recipientName: "Maria Garcia",
        });

        // Total del pedido: 5000 subtotal + zone.standard_cents
        const grandTotal = priceCents + zone.standard_cents;
        expect(grandTotal).toBeGreaterThan(2500);

        const order = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer One",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity: 1,
                unitPriceCents: priceCents,
                productTitle: "Test Product",
                variantTitle: "Standard",
                sku: "TEST-SKU",
              },
            ],
            shippingZone: zone,
            giftCardCode: card.code,
          },
          db,
        );

        expect(order.paymentMethod).toBe("bank_transfer");
        expect(order.paymentStatus).toBe("pending");
        expect(order.giftCardTotalCents).toBe(2500);

        // Tarjeta tiene retención activa (reserved = 2500, available = 0)
        const cardDuringHold = await getGiftCardByCode(db, card.code);
        expect(cardDuringHold!.balance_cents).toBe(2500);
        expect(cardDuringHold!.reserved_cents).toBe(2500);
        expect(giftCardAvailableCents(cardDuringHold!)).toBe(0);

        // Dos pagos registrados: gift_card 'processing' y bank_transfer 'requires_action'
        const orderPayments = await db
          .select()
          .from(schema.payments)
          .where(eq(schema.payments.order_id, order.orderId));
        expect(orderPayments).toHaveLength(2);
        const gcPayment = orderPayments.find((p) => p.provider === "gift_card");
        const btPayment = orderPayments.find((p) => p.provider === "bank_transfer");
        expect(gcPayment).toBeDefined();
        expect(gcPayment!.status).toBe("processing");
        expect(gcPayment!.amount_cents).toBe(2500);
        expect(btPayment).toBeDefined();
        expect(btPayment!.status).toBe("requires_action");
        expect(btPayment!.amount_cents).toBe(grandTotal - 2500);

        // Stock reservado = 1
        const stockBefore = await readStock(tx, variantId);
        expect(stockBefore.stock_reserved).toBe(1);

        // Admin confirma la transferencia
        const confirmResult = await confirmBankTransfer(db, {
          orderId: order.orderId,
          adminId,
          transferReference: "TXN-TEST-001",
        });
        expect(confirmResult.status).toBe("confirmed");

        // Saldo de tarjeta capturado definitivamente (balance 0, reserved 0)
        const cardAfterCapture = await getGiftCardByCode(db, card.code);
        expect(cardAfterCapture!.balance_cents).toBe(0);
        expect(cardAfterCapture!.reserved_cents).toBe(0);

        // Todos los pagos marcados como 'succeeded'
        const paymentsAfter = await db
          .select()
          .from(schema.payments)
          .where(eq(schema.payments.order_id, order.orderId));
        expect(paymentsAfter.every((p) => p.status === "succeeded")).toBe(true);

        // Stock comprometido
        const stockAfter = await readStock(tx, variantId);
        expect(stockAfter.stock_reserved).toBe(0);
        expect(stockAfter.stock_on_hand).toBe(9);
      }));

    // 2) Parcial: cancelOrder devuelve el saldo
    it("parcial -> cancelOrder devuelve el saldo", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);
        const zone = await getShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 10, 5000);

        // Emitir tarjeta de $25 (2500 cents)
        const card = await issueGiftCard(db, {
          amountCents: 2500,
        });

        const order = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer Two",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity: 1,
                unitPriceCents: priceCents,
                productTitle: "Test Product",
                variantTitle: "Standard",
                sku: "TEST-SKU-2",
              },
            ],
            shippingZone: zone,
            giftCardCode: card.code,
          },
          db,
        );

        // Saldo apartado
        const cardDuring = await getGiftCardByCode(db, card.code);
        expect(cardDuring!.reserved_cents).toBe(2500);

        // Admin cancela el pedido
        const cancelResult = await cancelOrder(db, {
          orderId: order.orderId,
          adminId,
          reason: "Cliente solicitó cancelación",
        });
        expect(cancelResult.status).toBe("cancelled");

        // Saldo devuelto completamente a disponible
        const cardAfterCancel = await getGiftCardByCode(db, card.code);
        expect(cardAfterCancel!.balance_cents).toBe(2500);
        expect(cardAfterCancel!.reserved_cents).toBe(0);
        expect(giftCardAvailableCents(cardAfterCancel!)).toBe(2500);

        // Stock liberado
        const stockAfter = await readStock(tx, variantId);
        expect(stockAfter.stock_reserved).toBe(0);
        expect(stockAfter.stock_on_hand).toBe(10);
      }));

    // 3) Total: pedido pagado, stock comprometido, saldo en 0
    it("total -> pedido pagado, stock comprometido, saldo en 0", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getShippingZone(tx);

        // Fijar precio para que total sea exactamente $100 (10000 cents)
        const itemPrice = 10000 - zone.standard_cents;
        const { variantId } = await createVariantWithStock(tx, 10, itemPrice);

        // Emitir tarjeta de $100 (10000 cents)
        const card = await issueGiftCard(db, {
          amountCents: 10000,
        });

        const order = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer Three",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity: 1,
                unitPriceCents: itemPrice,
                productTitle: "Test Product",
                variantTitle: "Standard",
                sku: "TEST-SKU-3",
              },
            ],
            shippingZone: zone,
            giftCardCode: card.code,
          },
          db,
        );

        // Verificaciones del pedido pagado 100% con tarjeta
        expect(order.paymentMethod).toBe("gift_card");
        expect(order.paymentStatus).toBe("paid");
        expect(order.giftCardTotalCents).toBe(10000);

        // Saldo de la tarjeta consumido (balance 0, reserved 0)
        const cardAfter = await getGiftCardByCode(db, card.code);
        expect(cardAfter!.balance_cents).toBe(0);
        expect(cardAfter!.reserved_cents).toBe(0);

        // Stock descontado directamente (commit_stock)
        const stockAfter = await readStock(tx, variantId);
        expect(stockAfter.stock_reserved).toBe(0);
        expect(stockAfter.stock_on_hand).toBe(9);

        // Una sola fila en payments: gift_card 'succeeded'
        const orderPayments = await db
          .select()
          .from(schema.payments)
          .where(eq(schema.payments.order_id, order.orderId));
        expect(orderPayments).toHaveLength(1);
        expect(orderPayments[0].provider).toBe("gift_card");
        expect(orderPayments[0].method).toBe("gift_card");
        expect(orderPayments[0].status).toBe("succeeded");
        expect(orderPayments[0].amount_cents).toBe(10000);

        // Evento payment_confirmed registrado por 'system'
        const events = await db
          .select()
          .from(schema.orderEvents)
          .where(eq(schema.orderEvents.order_id, order.orderId));
        const confirmEvent = events.find((e) => e.event_type === "payment_confirmed");
        expect(confirmEvent).toBeDefined();
        expect(confirmEvent!.created_by).toBe("system");
        expect(confirmEvent!.message).toBe("Pagado con tarjeta de regalo");
      }));

    // 4) Tarjeta con menos saldo que el total aplica solo su disponible
    it("tarjeta con menos saldo que el total aplica solo su disponible", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 5, 5000);

        // Tarjeta de $25 (2500 cents)
        const card = await issueGiftCard(db, {
          amountCents: 2500,
        });

        const totalCents = priceCents + zone.standard_cents; // ~5995

        const order = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer Four",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity: 1,
                unitPriceCents: priceCents,
                productTitle: "Test Product",
                variantTitle: "Standard",
                sku: "TEST-SKU-4",
              },
            ],
            shippingZone: zone,
            giftCardCode: card.code,
          },
          db,
        );

        // Aplica únicamente los 2500 disponibles
        expect(order.giftCardTotalCents).toBe(2500);
        expect(order.grandTotalCents).toBe(totalCents);
        expect(order.paymentMethod).toBe("bank_transfer");

        const payments = await db
          .select()
          .from(schema.payments)
          .where(eq(schema.payments.order_id, order.orderId));
        const bt = payments.find((p) => p.provider === "bank_transfer");
        expect(bt!.amount_cents).toBe(totalCents - 2500);
      }));

    // 5) Segunda compra con la misma tarjeta usa el saldo restante
    it("segunda compra con la misma tarjeta usa el saldo restante", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getShippingZone(tx);

        // Tarjeta de $100 (10000 cents)
        const card = await issueGiftCard(db, {
          amountCents: 10000,
        });

        // Primera compra: pedido de $50 total
        const firstItemPrice = 5000 - zone.standard_cents;
        const { variantId: var1 } = await createVariantWithStock(tx, 5, firstItemPrice);

        const order1 = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer Five",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId: var1,
                quantity: 1,
                unitPriceCents: firstItemPrice,
                productTitle: "Product 1",
                variantTitle: "Standard",
                sku: "SKU-1",
              },
            ],
            shippingZone: zone,
            giftCardCode: card.code,
          },
          db,
        );

        expect(order1.paymentMethod).toBe("gift_card");
        expect(order1.giftCardTotalCents).toBe(5000);

        // Saldo restante en tarjeta = 5000 cents
        const cardAfterFirst = await getGiftCardByCode(db, card.code);
        expect(cardAfterFirst!.balance_cents).toBe(5000);
        expect(cardAfterFirst!.reserved_cents).toBe(0);
        expect(giftCardAvailableCents(cardAfterFirst!)).toBe(5000);

        // Segunda compra: pedido de $70 total (7000 cents)
        const secondItemPrice = 7000 - zone.standard_cents;
        const { variantId: var2 } = await createVariantWithStock(tx, 5, secondItemPrice);

        const order2 = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer Five",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId: var2,
                quantity: 1,
                unitPriceCents: secondItemPrice,
                productTitle: "Product 2",
                variantTitle: "Standard",
                sku: "SKU-2",
              },
            ],
            shippingZone: zone,
            giftCardCode: card.code,
          },
          db,
        );

        // La segunda compra usa los 5000 restantes y requiere transferir 2000
        expect(order2.paymentMethod).toBe("bank_transfer");
        expect(order2.giftCardTotalCents).toBe(5000);
        expect(order2.grandTotalCents).toBe(7000);

        const cardAfterSecond = await getGiftCardByCode(db, card.code);
        expect(cardAfterSecond!.balance_cents).toBe(5000);
        expect(cardAfterSecond!.reserved_cents).toBe(5000);
        expect(giftCardAvailableCents(cardAfterSecond!)).toBe(0);
      }));

    // 6) 3 unidades -> envío standard gratis sin importar el monto
    it("3 unidades -> envío standard gratis sin importar el monto", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 10, 1000);

        const order = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Buyer Six",
              line1: "123 George St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2000",
              whatsapp: "+61412345678",
            },
            lines: [
              {
                variantId,
                quantity: 3,
                unitPriceCents: priceCents,
                productTitle: "Test Product",
                variantTitle: "Standard",
                sku: "TEST-SKU-6",
              },
            ],
            shippingZone: zone,
          },
          db,
        );

        expect(order.grandTotalCents).toBe(3000);
        const [savedOrder] = await db
          .select({ shipping_total_cents: schema.orders.shipping_total_cents })
          .from(schema.orders)
          .where(eq(schema.orders.id, order.orderId));
        expect(savedOrder.shipping_total_cents).toBe(0);
      }));

    // 7) Checkout simplificado: email null, phone normalizado, dirección AU sin state ni last_name
    it("checkout simplificado guarda email null, phone normalizado y dirección AU sin state ni last_name", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const zone = await getShippingZone(tx);
        const { variantId, priceCents } = await createVariantWithStock(tx, 5, 4500);
        const normalizedPhone = normalizeMobile("0412 345 678")!;

        const order = await placeCheckoutOrder(
          {
            input: {
              customer_name: "Simplified Buyer",
              line1: "42 Pitt St",
              suburb: "Manly",
              city: "Sydney",
              postcode: "2095",
              whatsapp: normalizedPhone,
            },
            lines: [
              {
                variantId,
                quantity: 1,
                unitPriceCents: priceCents,
                productTitle: "Test Product",
                variantTitle: "Standard",
                sku: "TEST-SKU-7",
              },
            ],
            shippingZone: zone,
          },
          db,
        );

        const [savedOrder] = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, order.orderId));
        expect(savedOrder.email).toBeNull();
        expect(savedOrder.customer_name).toBe("Simplified Buyer");
        expect(savedOrder.phone).toBe("+61412345678");
        expect(savedOrder.shipping_method).toBe("standard");

        const [savedAddress] = await db
          .select()
          .from(schema.orderAddresses)
          .where(eq(schema.orderAddresses.order_id, order.orderId));
        expect(savedAddress.first_name).toBe("Simplified Buyer");
        expect(savedAddress.last_name).toBeNull();
        expect(savedAddress.line1).toBe("42 Pitt St");
        expect(savedAddress.suburb).toBe("Manly");
        expect(savedAddress.city).toBe("Sydney");
        expect(savedAddress.postcode).toBe("2095");
        expect(savedAddress.country).toBe("AU");
        expect(savedAddress.state).toBeNull();
        expect(savedAddress.phone).toBe("+61412345678");
      }));
  },
);
