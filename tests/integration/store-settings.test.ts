import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url ? "store_settings ABN" : "store_settings ABN (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    async function ensureRow(tx: Tx) {
      await tx`
        insert into store_settings (id, legal_name, abn, support_email)
        values (true, 'Test Store', '12345678901', 'test@example.com')
        on conflict (id) do nothing
      `;
    }

    it("allows a store without ABN", () =>
      inTx(async (tx) => {
        await ensureRow(tx);
        await tx`update store_settings set abn = null`;
        const [row] = await tx<{ abn: string | null }[]>`select abn from store_settings`;
        expect(row.abn).toBeNull();
      }));

    it("is not GST registered unless set explicitly", () =>
      inTx(async (tx) => {
        await tx`delete from store_settings`;
        await tx`
          insert into store_settings (id, legal_name, support_email)
          values (true, 'Test Store', 'test@example.com')
        `;
        const [row] = await tx<{ gst_registered: boolean }[]>`select gst_registered from store_settings`;
        expect(row.gst_registered).toBe(false);
      }));

    it("still rejects an ABN that is not 11 digits", async () => {
      await expect(
        inTx(async (tx) => {
          await ensureRow(tx);
          await tx`update store_settings set abn = '123'`;
        }),
      ).rejects.toThrow(/store_settings_abn_check|check constraint/);
    });
  },
);
