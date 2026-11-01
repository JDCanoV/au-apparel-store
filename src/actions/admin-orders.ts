"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { AdminOrderError, cancelOrder, confirmBankTransfer } from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";

export type AdminOrderActionState = {
  error?: string | null;
  success?: boolean;
  status?: string;
} | null;

const confirmPaymentSchema = z.object({
  orderId: z.string().uuid("ID de pedido inválido"),
  transferReference: z
    .string()
    .trim()
    .max(100, "La referencia no puede superar 100 caracteres")
    .optional()
    .transform((val) => val || undefined),
});

const cancelOrderSchema = z.object({
  orderId: z.string().uuid("ID de pedido inválido"),
  reason: z
    .string()
    .trim()
    .max(300, "El motivo no puede superar 300 caracteres")
    .optional()
    .transform((val) => val || undefined),
});

/**
 * Server action para confirmar el pago por transferencia bancaria de un pedido.
 * Valida rol admin primero, valida inputs con Zod, ejecuta la lógica de dominio
 * y revalida la lista y el detalle del pedido.
 */
export async function confirmPaymentAction(
  _prevState: AdminOrderActionState,
  formData: FormData,
): Promise<AdminOrderActionState> {
  const user = await requireAdmin();

  const rawOrderId = formData.get("orderId") ?? formData.get("order_id");
  const rawRef = formData.get("transferReference") ?? formData.get("transfer_reference");

  const parsed = confirmPaymentSchema.safeParse({
    orderId: rawOrderId ? String(rawOrderId).trim() : "",
    transferReference: rawRef ? String(rawRef).trim() : undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  try {
    const db = getDb();
    const result = await confirmBankTransfer(db, {
      orderId: parsed.data.orderId,
      adminId: user.id,
      transferReference: parsed.data.transferReference,
    });

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${parsed.data.orderId}`);

    return {
      success: true,
      status: result.status,
    };
  } catch (err: unknown) {
    if (err instanceof AdminOrderError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo confirmar el pago. Intenta de nuevo.",
    };
  }
}

/**
 * Server action para cancelar un pedido pendiente.
 * Valida rol admin primero, valida inputs con Zod, ejecuta la lógica de dominio
 * y revalida la lista y el detalle del pedido.
 */
export async function cancelOrderAction(
  _prevState: AdminOrderActionState,
  formData: FormData,
): Promise<AdminOrderActionState> {
  const user = await requireAdmin();

  const rawOrderId = formData.get("orderId") ?? formData.get("order_id");
  const rawReason = formData.get("reason");

  const parsed = cancelOrderSchema.safeParse({
    orderId: rawOrderId ? String(rawOrderId).trim() : "",
    reason: rawReason ? String(rawReason).trim() : undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  try {
    const db = getDb();
    const result = await cancelOrder(db, {
      orderId: parsed.data.orderId,
      adminId: user.id,
      reason: parsed.data.reason,
    });

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${parsed.data.orderId}`);

    return {
      success: true,
      status: result.status,
    };
  } catch (err: unknown) {
    if (err instanceof AdminOrderError) {
      return { error: err.message };
    }
    console.error(err);
    return {
      error: "No se pudo cancelar el pedido. Intenta de nuevo.",
    };
  }
}
