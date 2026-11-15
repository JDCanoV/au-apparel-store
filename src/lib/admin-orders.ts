import { and, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import {
  orderEvents,
  orders,
  payments,
  stockReservations,
} from "./db/schema";
import type * as schema from "./db/schema";
import { captureGiftCardHold, releaseGiftCardHold } from "./gift-cards";

export type AdminOrdersDb = PostgresJsDatabase<typeof schema>;
export type AdminOrdersTx = Parameters<Parameters<AdminOrdersDb["transaction"]>[0]>[0];

/**
 * Confirma el stock reservado para un pedido ejecutando commit_stock
 * sobre todas las reservas activas asociadas.
 */
export async function commitOrderStock(
  tx: AdminOrdersTx,
  orderId: string,
  note = "Pago confirmado",
): Promise<void> {
  const activeReservations = await tx
    .select()
    .from(stockReservations)
    .where(
      and(
        eq(stockReservations.order_id, orderId),
        eq(stockReservations.status, "active"),
      ),
    );

  for (const reservation of activeReservations) {
    await tx.execute(
      sql`select commit_stock(${reservation.id}::uuid, ${note})`,
    );
  }
}

export type AdminOrderErrorCode =
  | "order_not_found"
  | "order_cancelled_or_expired"
  | "order_already_paid";

/**
 * Error de dominio para operaciones sobre pedidos en el panel admin.
 * Permite distinguir errores de validación/negocio esperados de fallos
 * inesperados de infraestructura (ej: base de datos / SQL).
 */
export class AdminOrderError extends Error {
  readonly code: AdminOrderErrorCode;

  constructor(message: string, code: AdminOrderErrorCode) {
    super(message);
    this.name = "AdminOrderError";
    this.code = code;
  }
}

export interface ConfirmBankTransferParams {
  orderId: string;
  adminId: string;
  transferReference?: string | null;
}

export type ConfirmBankTransferResult =
  | { status: "confirmed" }
  | { status: "already_paid" };

/**
 * Confirma el pago de un pedido por transferencia bancaria en una única transacción.
 * - Idempotente: si ya está pagado, retorna { status: 'already_paid' } sin modificar nada.
 * - Si no está pendiente o no es transferencia: lanza AdminOrderError explicativo.
 * - Realiza commit del stock reservado para cada reserva activa.
 * - Actualiza pagos a 'succeeded' registrando admin, timestamp y referencia.
 * - Marca la orden como 'paid'.
 * - Inserta el evento en order_events con created_by 'admin:<adminId>'.
 */
export async function confirmBankTransfer(
  db: AdminOrdersDb,
  { orderId, adminId, transferReference }: ConfirmBankTransferParams,
): Promise<ConfirmBankTransferResult> {
  const run = async (tx: AdminOrdersTx): Promise<ConfirmBankTransferResult> => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");

    if (!order) {
      throw new AdminOrderError("Pedido no encontrado", "order_not_found");
    }

    if (order.payment_status === "paid") {
      return { status: "already_paid" };
    }

    if (order.payment_status !== "pending" || order.payment_method !== "bank_transfer") {
      throw new AdminOrderError(
        "El pedido esta cancelado o vencido",
        "order_cancelled_or_expired",
      );
    }

    await commitOrderStock(tx, order.id, "Transferencia confirmada por admin");
    await captureGiftCardHold(tx, order.id);

    const ref = transferReference?.trim() || null;

    await tx
      .update(payments)
      .set({
        status: "succeeded",
        confirmed_by: adminId,
        confirmed_at: sql`now()`,
        transfer_reference: ref,
        updated_at: sql`now()`,
      })
      .where(eq(payments.order_id, order.id));

    await tx
      .update(orders)
      .set({
        payment_status: "paid",
        updated_at: sql`now()`,
      })
      .where(eq(orders.id, order.id));

    const eventMessage = ref
      ? `Transferencia confirmada por admin. Ref: ${ref}`
      : "Transferencia confirmada por admin";

    await tx.insert(orderEvents).values({
      order_id: order.id,
      event_type: "payment_confirmed",
      message: eventMessage,
      created_by: `admin:${adminId}`,
    });

    return { status: "confirmed" };
  };

  return await db.transaction(run);
}

export interface CancelOrderParams {
  orderId: string;
  adminId: string;
  reason?: string | null;
}

export type CancelOrderResult =
  | { status: "cancelled" }
  | { status: "already_cancelled" };

/**
 * Cancela un pedido en una única transacción.
 * - Idempotente: si ya está cancelado, retorna { status: 'already_cancelled' }.
 * - Si ya está pagado: lanza AdminOrderError ("No se puede cancelar un pedido pagado").
 * - Libera el stock reservado de cada reserva activa via release_stock(..., 'released').
 * - Actualiza pagos a 'failed'.
 * - Marca la orden como 'cancelled' con cancelled_at = now().
 * - Inserta el evento en order_events con created_by 'admin:<adminId>' y el motivo.
 */
export async function cancelOrder(
  db: AdminOrdersDb,
  { orderId, adminId, reason }: CancelOrderParams,
): Promise<CancelOrderResult> {
  const run = async (tx: AdminOrdersTx): Promise<CancelOrderResult> => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");

    if (!order) {
      throw new AdminOrderError("Pedido no encontrado", "order_not_found");
    }

    if (order.payment_status === "cancelled") {
      return { status: "already_cancelled" };
    }

    if (order.payment_status === "paid") {
      throw new AdminOrderError(
        "No se puede cancelar un pedido pagado",
        "order_already_paid",
      );
    }

    const activeReservations = await tx
      .select()
      .from(stockReservations)
      .where(
        and(
          eq(stockReservations.order_id, order.id),
          eq(stockReservations.status, "active"),
        ),
      );

    for (const reservation of activeReservations) {
      await tx.execute(
        sql`select release_stock(${reservation.id}::uuid, 'released')`,
      );
    }

    await releaseGiftCardHold(tx, order.id);

    await tx
      .update(payments)
      .set({
        status: "failed",
        updated_at: sql`now()`,
      })
      .where(eq(payments.order_id, order.id));

    await tx
      .update(orders)
      .set({
        payment_status: "cancelled",
        cancelled_at: sql`now()`,
        updated_at: sql`now()`,
      })
      .where(eq(orders.id, order.id));

    const cleanReason = reason?.trim() || null;

    await tx.insert(orderEvents).values({
      order_id: order.id,
      event_type: "order_cancelled",
      message: cleanReason,
      created_by: `admin:${adminId}`,
    });

    return { status: "cancelled" };
  };

  return await db.transaction(run);
}

/**
 * Cuenta los pedidos que tienen pago pendiente de confirmar.
 */
export async function getPendingOrdersCount(db: AdminOrdersDb): Promise<number> {
  try {
    const [result] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(eq(orders.payment_status, "pending"));
    return Number(result?.count ?? 0);
  } catch (error) {
    // El contador del menu no debe tumbar todo el admin.
    console.error("Error al contar pedidos pendientes:", error);
    return 0;
  }
}
