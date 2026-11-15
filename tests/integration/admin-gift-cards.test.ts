import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  GIFT_CARD_AMOUNTS_CENTS,
  GiftCardError,
  getGiftCardWithTransactions,
  giftCardAvailableCents,
  holdGiftCard,
  issueGiftCard,
  listGiftCards,
  voidGiftCard,
} from "../../src/lib/gift-cards";
import { adminGiftCardsMessages } from "../../src/lib/i18n/messages/admin-gift-cards";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url
    ? "admin gift cards integration"
    : "admin gift cards integration (skipped: set DATABASE_URL)",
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

    async function createOrder(tx: Tx) {
      const tag = crypto.randomUUID().slice(0, 8);
      const [order] = await tx<{ id: string }[]>`
        insert into orders (email)
        values (${`buyer-${tag}@example.com`})
        returning id`;
      return order.id;
    }

    it("issues a gift card with $50 and verifies details and transactions", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, {
          amountCents: 5000,
          recipientName: "Sarah Connor",
          recipientContact: "+61412345678",
          note: "Gift for birthday",
        });

        expect(card.id).toBeDefined();
        expect(card.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
        expect(card.initial_cents).toBe(5000);
        expect(card.balance_cents).toBe(5000);
        expect(card.reserved_cents).toBe(0);
        expect(card.status).toBe("active");
        expect(card.recipient_name).toBe("Sarah Connor");
        expect(card.recipient_contact).toBe("+61412345678");
        expect(card.note).toBe("Gift for birthday");

        const data = await getGiftCardWithTransactions(db, card.id);
        expect(data).not.toBeNull();
        expect(data!.card.id).toBe(card.id);
        expect(data!.transactions.length).toBe(1);
        expect(data!.transactions[0].type).toBe("issue");
        expect(data!.transactions[0].amount_cents).toBe(5000);
        expect(data!.transactions[0].balance_after_cents).toBe(5000);
      }));

    it("rejects invalid amounts not in GIFT_CARD_AMOUNTS_CENTS", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        await expect(
          issueGiftCard(db, {
            amountCents: 3000,
          }),
        ).rejects.toThrowError(GiftCardError);
      }));

    it("lists gift cards with active and void filters", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card1 = await issueGiftCard(db, { amountCents: 2500 });
        const card2 = await issueGiftCard(db, { amountCents: 5000 });

        await voidGiftCard(db, card2.id, null, "Customer cancellation");

        const activeCards = await listGiftCards(db, { status: "active" });
        const voidedCards = await listGiftCards(db, { status: "void" });
        const allCards = await listGiftCards(db);

        expect(activeCards.some((c) => c.id === card1.id)).toBe(true);
        expect(activeCards.some((c) => c.id === card2.id)).toBe(false);

        expect(voidedCards.some((c) => c.id === card2.id)).toBe(true);
        expect(voidedCards.some((c) => c.id === card1.id)).toBe(false);

        expect(allCards.some((c) => c.id === card1.id)).toBe(true);
        expect(allCards.some((c) => c.id === card2.id)).toBe(true);
      }));

    it("voiding a card updates status and adds audit transaction", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 10000 });

        await voidGiftCard(db, {
          id: card.id,
          note: "Void requested",
        });

        const data = await getGiftCardWithTransactions(db, card.id);
        expect(data).not.toBeNull();
        expect(data!.card.status).toBe("void");
        expect(data!.card.voided_at).not.toBeNull();

        const voidTx = data!.transactions.find((t) => t.type === "void");
        expect(voidTx).toBeDefined();
        expect(voidTx!.note).toBe("Void requested");
      }));

    it("prevents voiding a card with active hold", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const card = await issueGiftCard(db, { amountCents: 5000 });
        const orderId = await createOrder(tx);

        await holdGiftCard(db, card.code, orderId, 2500);

        await expect(
          tx.savepoint((sp) => voidGiftCard(createTestDb(sp), card.id)),
        ).rejects.toMatchObject({ code: "GIFT_CARD_HAS_HOLDS" });
      }));
  },
);
