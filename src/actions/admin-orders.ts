"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { AdminOrderError, cancelOrder, confirmBankTransfer } from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { adminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { getLocale } from "@/lib/i18n/server";

export type AdminOrderActionState = {
  error?: string | null;
  success?: boolean;
  status?: string;
} | null;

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
  const locale = await getLocale();
  const t = adminOrdersMessages[locale];

  const confirmPaymentSchema = z.object({
    orderId: z.string().uuid(t.actionErrors.invalidOrderId),
    transferReference: z
      .string()
      .trim()
      .max(100, t.actionErrors.refTooLong)
      .optional()
      .transform((val) => val || undefined),
  });

  const rawOrderId = formData.get("orderId") ?? formData.get("order_id");
  const rawRef = formData.get("transferReference") ?? formData.get("transfer_reference");

  const parsed = confirmPaymentSchema.safeParse({
    orderId: rawOrderId ? String(rawOrderId).trim() : "",
    transferReference: rawRef ? String(rawRef).trim() : undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actionErrors.invalidData,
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
      return { error: t.actionErrors[err.code] ?? err.message };
    }
    console.error(err);
    return {
      error: t.actionErrors.confirmFailed,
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
  const locale = await getLocale();
  const t = adminOrdersMessages[locale];

  const cancelOrderSchema = z.object({
    orderId: z.string().uuid(t.actionErrors.invalidOrderId),
    reason: z
      .string()
      .trim()
      .max(300, t.actionErrors.reasonTooLong)
      .optional()
      .transform((val) => val || undefined),
  });

  const rawOrderId = formData.get("orderId") ?? formData.get("order_id");
  const rawReason = formData.get("reason");

  const parsed = cancelOrderSchema.safeParse({
    orderId: rawOrderId ? String(rawOrderId).trim() : "",
    reason: rawReason ? String(rawReason).trim() : undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actionErrors.invalidData,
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
      return { error: t.actionErrors[err.code] ?? err.message };
    }
    console.error(err);
    return {
      error: t.actionErrors.cancelFailed,
    };
  }
}
