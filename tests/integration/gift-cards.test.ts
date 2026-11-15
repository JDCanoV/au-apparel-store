import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  GiftCardError,
  captureGiftCardHold,
  generateGiftCardCode,
  getGiftCardByCode,
  getGiftCardWithTransactions,
  giftCardAvailableCents,
  holdGiftCard,
  issueGiftCard,
  listGiftCards,
  releaseGiftCardHold,
  voidGiftCard,
} from "../../src/lib/gift-cards";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url ? "gift cards database & domain integration" : "gift cards integration (skipped: set DATABASE_URL)",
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

    async function createOrder(tx: Tx, expiresAt?: string) {
      const tag = crypto.randomUUID().slice(0, 8);
      const [order] = await tx<{ id: string }[]>`
        insert into orders (email, expires_at)
        values (${`buyer-${tag}@example.com`}, ${expiresAt ? tx`${expiresAt}::timestamptz` : null})
        returning id`;
      return order.id;
    }

    it("emitir -> saldo y movimiento", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        const card = await issueGiftCard(db, {
          amountCents: 5000,
          recipientName: "Maria Garcia",
          recipientContact: "maria@example.com",
          note: "Regalo de cumple",
        });

        expect(card.id).toBeDefined();
        expect(card.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
        expect(card.initial_cents).toBe(5000);
        expect(card.balance_cents).toBe(5000);
        expect(card.reserved_cents).toBe(0);
        expect(card.currency).toBe("AUD");
        expect(card.status).toBe("active");
        expect(card.recipient_name).toBe("Maria Garcia");
        expect(card.recipient_contact).toBe("maria@example.com");
        expect(card.note).toBe("Regalo de cumple");

        // Movimiento de emisión creado
        const detail = await getGiftCardWithTransactions(db, card.id);
        expect(detail).not.toBeNull();
        expect(detail!.transactions).toHaveLength(1);
        const [firstTx] = detail!.transactions;
        expect(firstTx.type).toBe("issue");
        expect(firstTx.amount_cents).toBe(5000);
        expect(firstTx.balance_after_cents).toBe(5000);
        expect(firstTx.order_id).toBeNull();

        // getGiftCardByCode
        const found = await getGiftCardByCode(db, card.code.toLowerCase());
        expect(found).not.toBeNull();
        expect(found!.id).toBe(card.id);

        // listGiftCards
        const list = await listGiftCards(db, { status: "active" });
        expect(list.some((c) => c.id === card.id)).toBe(true);
      }));

    it("monto no permitido", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        try {
          await issueGiftCard(db, { amountCents: 3000 });
          expect.fail("Debería haber fallado con AMOUNT_NOT_ALLOWED");
        } catch (err) {
          expect(err).toBeInstanceOf(GiftCardError);
          expect((err as GiftCardError).code).toBe("AMOUNT_NOT_ALLOWED");
        }
      }));

    it("hold correcto / insuficiente / tarjeta anulada / vencida", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        // 1. Hold correcto
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const order1 = await createOrder(tx);

        const held = await holdGiftCard(db, card.code, order1, 2000);
        expect(held).toBe(2000);

        const [cardAfterHold] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardAfterHold.balance_cents).toBe(5000);
        expect(cardAfterHold.reserved_cents).toBe(2000);
        expect(giftCardAvailableCents(cardAfterHold)).toBe(3000);

        const [holdRow] = await tx<schema.GiftCardHold[]>`
          select * from gift_card_holds where order_id = ${order1}`;
        expect(holdRow.status).toBe("active");
        expect(holdRow.amount_cents).toBe(2000);

        // 2. Hold insuficiente (en savepoint)
        const order2 = await createOrder(tx);
        await expect(
          tx.savepoint((sp) => holdGiftCard(createTestDb(sp), card.code, order2, 3500)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_INSUFFICIENT" });

        // 3. Hold tarjeta anulada
        const voidCard = await issueGiftCard(db, { amountCents: 10000 });
        await voidGiftCard(db, voidCard.id);
        const order3 = await createOrder(tx);
        await expect(
          tx.savepoint((sp) => holdGiftCard(createTestDb(sp), voidCard.code, order3, 2500)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_VOID" });

        // 4. Hold tarjeta vencida
        const expiredCode = generateGiftCardCode();
        const [expiredCard] = await tx<{ id: string; code: string }[]>`
          insert into gift_cards (
            code,
            initial_cents,
            balance_cents,
            reserved_cents,
            status,
            issued_at,
            expires_at
          ) values (
            ${expiredCode},
            5000,
            5000,
            0,
            'active',
            now() - interval '4 years',
            now() - interval '1 year'
          ) returning id, code`;

        const order4 = await createOrder(tx);
        await expect(
          tx.savepoint((sp) => holdGiftCard(createTestDb(sp), expiredCard.code, order4, 2500)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_EXPIRED" });
      }));

    it("hold dos veces del mismo pedido = idempotente", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const orderId = await createOrder(tx);

        const first = await holdGiftCard(db, card.code, orderId, 2500);
        const second = await holdGiftCard(db, card.code, orderId, 2500);

        expect(first).toBe(2500);
        expect(second).toBe(2500);

        const [cardRow] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardRow.reserved_cents).toBe(2500);

        const holds = await tx<schema.GiftCardHold[]>`
          select * from gift_card_holds where order_id = ${orderId}`;
        expect(holds).toHaveLength(1);
      }));

    it("capture baja balance y reserved, dos veces = idempotente", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const orderId = await createOrder(tx);

        await holdGiftCard(db, card.code, orderId, 2500);

        const captured = await captureGiftCardHold(db, orderId);
        expect(captured).toBe(2500);

        const [cardAfterFirst] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardAfterFirst.balance_cents).toBe(2500);
        expect(cardAfterFirst.reserved_cents).toBe(0);

        const [holdRow] = await tx<schema.GiftCardHold[]>`
          select * from gift_card_holds where order_id = ${orderId}`;
        expect(holdRow.status).toBe("captured");
        expect(holdRow.resolved_at).not.toBeNull();

        // Segunda captura: no-op idempotente
        const secondCapture = await captureGiftCardHold(db, orderId);
        expect(secondCapture).toBe(0);

        const [cardAfterSecond] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardAfterSecond.balance_cents).toBe(2500);
        expect(cardAfterSecond.reserved_cents).toBe(0);

        // Movimiento registrado
        const txs = await tx<schema.GiftCardTransaction[]>`
          select * from gift_card_transactions
           where gift_card_id = ${card.id} and type = 'capture'`;
        expect(txs).toHaveLength(1);
      }));

    it("release devuelve el disponible, dos veces = idempotente", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const orderId = await createOrder(tx);

        await holdGiftCard(db, card.code, orderId, 2500);

        const [cardDuringHold] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(giftCardAvailableCents(cardDuringHold)).toBe(2500);

        const released = await releaseGiftCardHold(db, orderId);
        expect(released).toBe(2500);

        const [cardAfterRelease] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardAfterRelease.balance_cents).toBe(5000);
        expect(cardAfterRelease.reserved_cents).toBe(0);
        expect(giftCardAvailableCents(cardAfterRelease)).toBe(5000);

        const [holdRow] = await tx<schema.GiftCardHold[]>`
          select * from gift_card_holds where order_id = ${orderId}`;
        expect(holdRow.status).toBe("released");
        expect(holdRow.resolved_at).not.toBeNull();

        // Segundo release: no-op idempotente
        const secondRelease = await releaseGiftCardHold(db, orderId);
        expect(secondRelease).toBe(0);

        const [cardAfterSecond] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardAfterSecond.reserved_cents).toBe(0);
        expect(giftCardAvailableCents(cardAfterSecond)).toBe(5000);
      }));

    it("dos holds de pedidos distintos no superan el saldo", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const orderA = await createOrder(tx);
        const orderB = await createOrder(tx);
        const orderC = await createOrder(tx);

        // Hold A: 3000
        expect(await holdGiftCard(db, card.code, orderA, 3000)).toBe(3000);

        // Hold B por 3000 excede saldo restante (2000)
        await expect(
          tx.savepoint((sp) => holdGiftCard(createTestDb(sp), card.code, orderB, 3000)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_INSUFFICIENT" });

        // Hold B por 2000 alcanza el saldo exacto
        expect(await holdGiftCard(db, card.code, orderB, 2000)).toBe(2000);

        // Hold C por 1 centavo ya no cabe
        await expect(
          tx.savepoint((sp) => holdGiftCard(createTestDb(sp), card.code, orderC, 1)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_INSUFFICIENT" });

        const [cardRow] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardRow.reserved_cents).toBe(5000);
        expect(giftCardAvailableCents(cardRow)).toBe(0);
      }));

    it("void con hold activo = error", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const orderId = await createOrder(tx);

        await holdGiftCard(db, card.code, orderId, 1000);

        // Intento de anular con hold activo debe fallar (en savepoint)
        await expect(
          tx.savepoint((sp) => voidGiftCard(createTestDb(sp), card.id)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_HAS_HOLDS" });

        // Si se libera la retención, ahora sí se puede anular
        await releaseGiftCardHold(db, orderId);
        await voidGiftCard(db, card.id);

        const [voidedCard] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(voidedCard.status).toBe("void");
        expect(voidedCard.voided_at).not.toBeNull();
      }));

    it("expire_unpaid_orders libera el hold", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });

        const [{ past }] = await tx<{ past: string }[]>`
          select (now() - interval '1 hour')::text as past`;
        const orderId = await createOrder(tx, past);

        await holdGiftCard(db, card.code, orderId, 2000);

        const [cardDuringHold] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardDuringHold.reserved_cents).toBe(2000);

        // Ejecutar cron de expiración
        await tx`select expire_unpaid_orders()`;

        const [order] = await tx<{ payment_status: string }[]>`
          select payment_status from orders where id = ${orderId}`;
        expect(order.payment_status).toBe("cancelled");

        const [hold] = await tx<schema.GiftCardHold[]>`
          select * from gift_card_holds where order_id = ${orderId}`;
        expect(hold.status).toBe("released");

        const [cardAfterExpiry] = await tx<schema.GiftCard[]>`
          select * from gift_cards where id = ${card.id}`;
        expect(cardAfterExpiry.reserved_cents).toBe(0);
        expect(giftCardAvailableCents(cardAfterExpiry)).toBe(5000);
      }));
  },
);
