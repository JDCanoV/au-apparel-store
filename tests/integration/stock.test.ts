import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url ? "stock SQL functions" : "stock SQL functions (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
  () => {
    const sql = postgres(url ?? "", { max: 1, onnotice: () => {} });
    afterAll(() => sql.end());

    // Each test runs in a transaction that is always rolled back.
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

    async function createVariant(tx: Tx, onHand: number) {
      const tag = crypto.randomUUID();
      const [product] = await tx<{ id: string }[]>`
        insert into products (slug, title) values (${"test-" + tag}, 'Test product')
        returning id`;
      const [variant] = await tx<{ id: string }[]>`
        insert into variants (product_id, sku, title, price_cents)
        values (${product.id}, ${"TEST-" + tag}, 'Test / M', 1000)
        returning id`;
      await tx`insert into inventory (variant_id, stock_on_hand) values (${variant.id}, ${onHand})`;
      return variant.id;
    }

    async function stock(tx: Tx, variantId: string) {
      const [row] = await tx<{ stock_on_hand: number; stock_reserved: number }[]>`
        select stock_on_hand, stock_reserved from inventory where variant_id = ${variantId}`;
      return row;
    }

    async function reserve(tx: Tx, variantId: string, qty: number) {
      const [row] = await tx<{ id: string }[]>`select reserve_stock(${variantId}, ${qty}) as id`;
      return row.id;
    }

    async function commit(tx: Tx, reservationId: string) {
      const [row] = await tx<{ result: string }[]>`select commit_stock(${reservationId}) as result`;
      return row.result;
    }

    async function release(tx: Tx, reservationId: string) {
      await tx`select release_stock(${reservationId})`;
    }

    it("reserve_stock increases stock_reserved", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        await reserve(tx, v, 2);
        expect(await stock(tx, v)).toEqual({ stock_on_hand: 5, stock_reserved: 2 });
      }));

    it("reserve_stock fails when quantity exceeds available stock", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 3);
        await reserve(tx, v, 2);
        await expect(reserve(tx, v, 2)).rejects.toThrow("STOCK_INSUFICIENTE");
      }));

    it("commit_stock twice is idempotent", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        const r = await reserve(tx, v, 2);
        expect(await commit(tx, r)).toBe("committed");
        expect(await commit(tx, r)).toBe("already_committed");
        expect(await stock(tx, v)).toEqual({ stock_on_hand: 3, stock_reserved: 0 });
      }));

    it("release_stock twice is idempotent", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        const r = await reserve(tx, v, 2);
        await release(tx, r);
        await release(tx, r);
        expect(await stock(tx, v)).toEqual({ stock_on_hand: 5, stock_reserved: 0 });
      }));

    it("commit_stock after release deducts on_hand when stock is available", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        const r = await reserve(tx, v, 2);
        await release(tx, r);
        expect(await commit(tx, r)).toBe("committed");
        expect(await stock(tx, v)).toEqual({ stock_on_hand: 3, stock_reserved: 0 });
      }));

    it("commit_stock after release fails with STOCK_AGOTADO_TRAS_PAGO when stock ran out", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        const r = await reserve(tx, v, 3);
        await release(tx, r);
        await reserve(tx, v, 4); // only 1 left available
        await expect(commit(tx, r)).rejects.toThrow("STOCK_AGOTADO_TRAS_PAGO");
      }));

    async function createPendingOrder(tx: Tx, expiresAt: string, reservationId: string) {
      const [order] = await tx<{ id: string }[]>`
        insert into orders (email, expires_at) values ('test@example.com', ${expiresAt}::timestamptz)
        returning id`;
      await tx`update stock_reservations set order_id = ${order.id} where id = ${reservationId}`;
      await tx`
        insert into payments (order_id, provider, method, status, amount_cents)
        values (${order.id}, 'bank_transfer', 'bank_transfer', 'requires_action', 5000)`;
      return order.id;
    }

    async function paymentStatus(tx: Tx, orderId: string) {
      const [p] = await tx<{ status: string }[]>`select status from payments where order_id = ${orderId}`;
      return p.status;
    }

    it("expire_unpaid_orders cancels expired orders and releases their stock", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        const r = await reserve(tx, v, 2);
        const [{ past }] = await tx<{ past: string }[]>`select (now() - interval '1 hour')::text as past`;
        const orderId = await createPendingOrder(tx, past, r);

        await tx`select expire_unpaid_orders()`;

        const [order] = await tx<{ payment_status: string }[]>`
          select payment_status from orders where id = ${orderId}`;
        const [res] = await tx<{ status: string }[]>`
          select status from stock_reservations where id = ${r}`;
        const events = await tx<{ event_type: string }[]>`
          select event_type from order_events where order_id = ${orderId}`;
        expect(order.payment_status).toBe("cancelled");
        expect(res.status).toBe("expired");
        expect(await stock(tx, v)).toEqual({ stock_on_hand: 5, stock_reserved: 0 });
        expect(events.map((e) => e.event_type)).toEqual(["order_expired"]);
        expect(await paymentStatus(tx, orderId)).toBe("failed");
      }));

    it("expire_unpaid_orders leaves non-expired pending orders untouched", () =>
      inTx(async (tx) => {
        const v = await createVariant(tx, 5);
        const r = await reserve(tx, v, 2);
        const [{ future }] = await tx<{ future: string }[]>`
          select (now() + interval '1 hour')::text as future`;
        const orderId = await createPendingOrder(tx, future, r);

        await tx`select expire_unpaid_orders()`;

        const [order] = await tx<{ payment_status: string }[]>`
          select payment_status from orders where id = ${orderId}`;
        const [res] = await tx<{ status: string }[]>`
          select status from stock_reservations where id = ${r}`;
        expect(order.payment_status).toBe("pending");
        expect(res.status).toBe("active");
        expect(await stock(tx, v)).toEqual({ stock_on_hand: 5, stock_reserved: 2 });
        expect(await paymentStatus(tx, orderId)).toBe("requires_action");
      }));
  },
);
