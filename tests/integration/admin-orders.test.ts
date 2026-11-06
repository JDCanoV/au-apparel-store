import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

import * as schema from "../../src/lib/db/schema";
import { AdminOrderError, cancelOrder, confirmBankTransfer } from "../../src/lib/admin-orders";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

type Tx = postgres.TransactionSql;

const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)(
  url ? "admin orders domain logic" : "admin orders domain logic (skipped: set TEST_DATABASE_URL or DATABASE_URL)",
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

    async function createVariantWithStock(tx: Tx, onHand: number) {
      const tag = crypto.randomUUID();
      const [product] = await tx<{ id: string }[]>`
        insert into products (slug, title) values (${"test-prod-" + tag}, 'Admin Test Product')
        returning id`;
      const [variant] = await tx<{ id: string }[]>`
        insert into variants (product_id, sku, title, price_cents)
        values (${product.id}, ${"TEST-SKU-" + tag}, 'Admin / M', 2500)
        returning id`;
      await tx`insert into inventory (variant_id, stock_on_hand) values (${variant.id}, ${onHand})`;
      return variant.id;
    }

    async function stock(tx: Tx, variantId: string) {
      const [row] = await tx<{ stock_on_hand: number; stock_reserved: number }[]>`
        select stock_on_hand, stock_reserved from inventory where variant_id = ${variantId}`;
      return row;
    }

    async function createPendingBankTransferOrder(tx: Tx, variantId: string, quantity: number) {
      const [res] = await tx<{ id: string }[]>`
        select reserve_stock(
          ${variantId}::uuid,
          ${quantity}::integer,
          now() + interval '24 hours',
          null,
          null
        ) as id`;

      const [order] = await tx<{ id: string }[]>`
        insert into orders (
          email,
          customer_name,
          phone,
          payment_method,
          payment_status,
          subtotal_cents,
          discount_total_cents,
          shipping_total_cents,
          grand_total_cents,
          expires_at
        ) values (
          'customer@example.com',
          'Test Customer',
          '+61412345678',
          'bank_transfer',
          'pending',
          ${quantity * 2500},
          0,
          0,
          ${quantity * 2500},
          now() + interval '24 hours'
        ) returning id`;

      await tx`update stock_reservations set order_id = ${order.id} where id = ${res.id}`;

      await tx`
        insert into payments (
          order_id,
          provider,
          method,
          status,
          amount_cents
        ) values (
          ${order.id},
          'bank_transfer',
          'bank_transfer',
          'requires_action',
          ${quantity * 2500}
        )`;

      return { orderId: order.id, reservationId: res.id };
    }

    it("confirmBankTransfer changes order to paid, updates payment, reduces stock_on_hand, and creates event", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const variantId = await createVariantWithStock(tx, 10);
        const { orderId } = await createPendingBankTransferOrder(tx, variantId, 2);

        expect(await stock(tx, variantId)).toEqual({ stock_on_hand: 10, stock_reserved: 2 });

        const adminId = await getAdminId(tx);
        const result = await confirmBankTransfer(db, {
          orderId,
          adminId,
          transferReference: "TX-REF-12345",
        });

        expect(result).toEqual({ status: "confirmed" });

        // stock_on_hand baja 2, stock_reserved vuelve a 0
        expect(await stock(tx, variantId)).toEqual({ stock_on_hand: 8, stock_reserved: 0 });

        // Order marked as paid
        const [order] = await tx<{ payment_status: string }[]>`
          select payment_status from orders where id = ${orderId}`;
        expect(order.payment_status).toBe("paid");

        // Payment status succeeded with confirmed_by and transfer_reference
        const [payment] = await tx<{
          status: string;
          confirmed_by: string;
          transfer_reference: string;
          confirmed_at: string;
        }[]>`
          select status, confirmed_by::text, transfer_reference, confirmed_at::text
          from payments where order_id = ${orderId}`;
        expect(payment.status).toBe("succeeded");
        expect(payment.confirmed_by).toBe(adminId);
        expect(payment.transfer_reference).toBe("TX-REF-12345");
        expect(payment.confirmed_at).toBeTruthy();

        // Order event payment_confirmed with created_by
        const events = await tx<{ event_type: string; created_by: string; message: string }[]>`
          select event_type, created_by, message from order_events where order_id = ${orderId}`;
        expect(events).toHaveLength(1);
        expect(events[0].event_type).toBe("payment_confirmed");
        expect(events[0].created_by).toBe(`admin:${adminId}`);
        expect(events[0].message).toContain("TX-REF-12345");
      }));

    it("confirmBankTransfer twice is idempotent and stock is only deducted once", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const variantId = await createVariantWithStock(tx, 5);
        const { orderId } = await createPendingBankTransferOrder(tx, variantId, 1);

        const adminId = await getAdminId(tx);
        const first = await confirmBankTransfer(db, { orderId, adminId });
        expect(first).toEqual({ status: "confirmed" });
        expect(await stock(tx, variantId)).toEqual({ stock_on_hand: 4, stock_reserved: 0 });

        const second = await confirmBankTransfer(db, { orderId, adminId });
        expect(second).toEqual({ status: "already_paid" });
        // Stock remains 4, not deducted again
        expect(await stock(tx, variantId)).toEqual({ stock_on_hand: 4, stock_reserved: 0 });
      }));

    it("cancelOrder releases stock, sets payment failed, marks order cancelled, and logs event", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const variantId = await createVariantWithStock(tx, 5);
        const { orderId, reservationId } = await createPendingBankTransferOrder(tx, variantId, 2);

        expect(await stock(tx, variantId)).toEqual({ stock_on_hand: 5, stock_reserved: 2 });

        const adminId = await getAdminId(tx);
        const result = await cancelOrder(db, {
          orderId,
          adminId,
          reason: "Cliente no envió comprobante a tiempo",
        });

        expect(result).toEqual({ status: "cancelled" });

        // Stock reserved is released, on_hand remains 5
        expect(await stock(tx, variantId)).toEqual({ stock_on_hand: 5, stock_reserved: 0 });

        // Reservation marked as released
        const [res] = await tx<{ status: string }[]>`
          select status from stock_reservations where id = ${reservationId}`;
        expect(res.status).toBe("released");

        // Order marked as cancelled with cancelled_at set
        const [order] = await tx<{ payment_status: string; cancelled_at: string }[]>`
          select payment_status, cancelled_at::text from orders where id = ${orderId}`;
        expect(order.payment_status).toBe("cancelled");
        expect(order.cancelled_at).toBeTruthy();

        // Payment status failed
        const [payment] = await tx<{ status: string }[]>`
          select status from payments where order_id = ${orderId}`;
        expect(payment.status).toBe("failed");

        // Event order_cancelled recorded
        const events = await tx<{ event_type: string; created_by: string; message: string }[]>`
          select event_type, created_by, message from order_events where order_id = ${orderId}`;
        expect(events).toHaveLength(1);
        expect(events[0].event_type).toBe("order_cancelled");
        expect(events[0].created_by).toBe(`admin:${adminId}`);
        expect(events[0].message).toBe("Cliente no envió comprobante a tiempo");
      }));

    it("cancelOrder twice is idempotent and returns already_cancelled", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const variantId = await createVariantWithStock(tx, 5);
        const { orderId } = await createPendingBankTransferOrder(tx, variantId, 1);

        const adminId = await getAdminId(tx);
        const first = await cancelOrder(db, { orderId, adminId });
        expect(first).toEqual({ status: "cancelled" });

        const second = await cancelOrder(db, { orderId, adminId });
        expect(second).toEqual({ status: "already_cancelled" });
      }));

    it("cannot confirm a cancelled order", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const variantId = await createVariantWithStock(tx, 5);
        const { orderId } = await createPendingBankTransferOrder(tx, variantId, 1);

        const adminId = await getAdminId(tx);
        await cancelOrder(db, { orderId, adminId });

        await expect(confirmBankTransfer(db, { orderId, adminId })).rejects.toThrow(
          AdminOrderError,
        );
        await expect(confirmBankTransfer(db, { orderId, adminId })).rejects.toThrow(
          "El pedido esta cancelado o vencido",
        );
        try {
          await confirmBankTransfer(db, { orderId, adminId });
        } catch (err) {
          expect(err).toBeInstanceOf(AdminOrderError);
          expect((err as AdminOrderError).code).toBe("order_cancelled_or_expired");
        }
      }));

    it("cannot cancel a paid order", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const variantId = await createVariantWithStock(tx, 5);
        const { orderId } = await createPendingBankTransferOrder(tx, variantId, 1);

        const adminId = await getAdminId(tx);
        await confirmBankTransfer(db, { orderId, adminId });

        await expect(cancelOrder(db, { orderId, adminId })).rejects.toThrow(
          AdminOrderError,
        );
        await expect(cancelOrder(db, { orderId, adminId })).rejects.toThrow(
          "No se puede cancelar un pedido pagado",
        );
        try {
          await cancelOrder(db, { orderId, adminId });
        } catch (err) {
          expect(err).toBeInstanceOf(AdminOrderError);
          expect((err as AdminOrderError).code).toBe("order_already_paid");
        }
      }));

    it("throws AdminOrderError with order_not_found code when order does not exist", () =>
      inTx(async (tx) => {
        const db = createTestDb(tx);
        const adminId = await getAdminId(tx);
        const fakeId = crypto.randomUUID();

        try {
          await confirmBankTransfer(db, { orderId: fakeId, adminId });
        } catch (err) {
          expect(err).toBeInstanceOf(AdminOrderError);
          expect((err as AdminOrderError).code).toBe("order_not_found");
        }

        try {
          await cancelOrder(db, { orderId: fakeId, adminId });
        } catch (err) {
          expect(err).toBeInstanceOf(AdminOrderError);
          expect((err as AdminOrderError).code).toBe("order_not_found");
        }
      }));
  },
);
