import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import {
  captureGiftCardHold,
  generateGiftCardCode,
  holdGiftCard,
  issueGiftCard,
  voidGiftCard,
} from "../../src/lib/gift-cards";
import {
  checkGiftCardBalance,
  formatGiftCardExpiryDate,
} from "../../src/lib/gift-card-balance";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url ? "gift card balance integration" : "gift card balance integration (skipped: set DATABASE_URL)",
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

    it("activa con saldo -> retorna montos y fecha, y omite datos sensibles", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        const card = await issueGiftCard(db, {
          amountCents: 5000,
          recipientName: "Maria Garcia",
          recipientContact: "maria@example.com",
          note: "Feliz cumpleanos",
        });

        // Consulta con formato normal
        const result = await checkGiftCardBalance(db, card.code);

        expect(result.found).toBe(true);
        expect(result.status).toBe("active");
        expect(result.code).toBe(card.code);
        expect(result.initialCents).toBe(5000);
        expect(result.balanceCents).toBe(5000);
        expect(result.availableCents).toBe(5000);
        expect(result.expiresAt).toBeDefined();

        // Omitir estrictamente datos sensibles
        expect(result).not.toHaveProperty("recipient_name");
        expect(result).not.toHaveProperty("recipient_contact");
        expect(result).not.toHaveProperty("note");
        expect(result).not.toHaveProperty("id");
        expect(result).not.toHaveProperty("issued_by");

        // Consulta en minusculas y sin guiones
        const rawInput = card.code.toLowerCase().replace(/-/g, "");
        const resultRaw = await checkGiftCardBalance(db, rawInput);
        expect(resultRaw.found).toBe(true);
        expect(resultRaw.status).toBe("active");
        expect(resultRaw.availableCents).toBe(5000);
      }));

    it("sin saldo -> status zero_balance y availableCents 0, omite datos sensibles", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        const card = await issueGiftCard(db, {
          amountCents: 2500,
          recipientName: "Carlos Lopez",
          note: "Premio sorteo",
        });

        const orderId = await createOrder(tx);
        await holdGiftCard(db, card.code, orderId, 2500);
        await captureGiftCardHold(db, orderId);

        const result = await checkGiftCardBalance(db, card.code);

        expect(result.found).toBe(true);
        expect(result.status).toBe("zero_balance");
        expect(result.initialCents).toBe(2500);
        expect(result.balanceCents).toBe(0);
        expect(result.availableCents).toBe(0);

        expect(result).not.toHaveProperty("recipient_name");
        expect(result).not.toHaveProperty("recipient_contact");
        expect(result).not.toHaveProperty("note");
        expect(result).not.toHaveProperty("id");
      }));

    it("anulada -> status void, omite datos sensibles", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        const card = await issueGiftCard(db, {
          amountCents: 10000,
          recipientName: "Privado",
          note: "Tarjeta anulada de prueba",
        });

        await voidGiftCard(db, card.id);

        const result = await checkGiftCardBalance(db, card.code);

        expect(result.found).toBe(true);
        expect(result.status).toBe("void");
        expect(result.availableCents).toBe(0);

        expect(result).not.toHaveProperty("recipient_name");
        expect(result).not.toHaveProperty("recipient_contact");
        expect(result).not.toHaveProperty("note");
        expect(result).not.toHaveProperty("id");
      }));

    it("inexistente o mal escrita -> status not_found y found false, omite datos sensibles", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        // Código inexistente sintácticamente válido
        const unusedCode = generateGiftCardCode();
        const resultUnused = await checkGiftCardBalance(db, unusedCode);
        expect(resultUnused.found).toBe(false);
        expect(resultUnused.status).toBe("not_found");
        expect(resultUnused).not.toHaveProperty("recipient_name");
        expect(resultUnused).not.toHaveProperty("note");
        expect(resultUnused).not.toHaveProperty("id");

        // Código con caracteres inválidos
        const resultInvalid = await checkGiftCardBalance(db, "CODIGO-INVALIDO-1234");
        expect(resultInvalid.found).toBe(false);
        expect(resultInvalid.status).toBe("not_found");
        expect(resultInvalid).not.toHaveProperty("recipient_name");
        expect(resultInvalid).not.toHaveProperty("note");
        expect(resultInvalid).not.toHaveProperty("id");
      }));

    it("vencida -> status expired y availableCents 0, omite datos sensibles", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);

        const expiredCode = generateGiftCardCode();
        const [expiredCard] = await tx<{ id: string; code: string; expires_at: Date }[]>`
          insert into gift_cards (
            code,
            initial_cents,
            balance_cents,
            reserved_cents,
            status,
            issued_at,
            expires_at,
            recipient_name,
            note
          ) values (
            ${expiredCode},
            5000,
            5000,
            0,
            'active',
            now() - interval '4 years',
            now() - interval '1 year',
            'Persona Secreta',
            'Nota confidencial'
          ) returning id, code, expires_at`;

        const result = await checkGiftCardBalance(db, expiredCard.code);

        expect(result.found).toBe(true);
        expect(result.status).toBe("expired");
        expect(result.availableCents).toBe(0);

        expect(result).not.toHaveProperty("recipient_name");
        expect(result).not.toHaveProperty("note");
        expect(result).not.toHaveProperty("id");

        // Formato de fecha con Sydney
        const formattedEn = formatGiftCardExpiryDate(expiredCard.expires_at, "en");
        const formattedEs = formatGiftCardExpiryDate(expiredCard.expires_at, "es");
        expect(formattedEn).toBeTruthy();
        expect(formattedEs).toBeTruthy();
      }));
  },
);
