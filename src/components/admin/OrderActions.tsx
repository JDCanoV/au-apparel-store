"use client";

import { useActionState } from "react";

import {
  cancelOrderAction,
  confirmPaymentAction,
  type AdminOrderActionState,
} from "@/actions/admin-orders";

interface OrderActionsProps {
  orderId: string;
}

export function OrderActions({ orderId }: OrderActionsProps) {
  const [confirmState, confirmFormAction, confirmPending] = useActionState<
    AdminOrderActionState,
    FormData
  >(confirmPaymentAction, null);

  const [cancelState, cancelFormAction, cancelPending] = useActionState<
    AdminOrderActionState,
    FormData
  >(cancelOrderAction, null);

  const handleCancelSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const ok = window.confirm(
      "¿Estás seguro de que deseas cancelar este pedido? Esta acción liberará el stock reservado y no se puede deshacer.",
    );
    if (!ok) {
      e.preventDefault();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Formulario de Confirmación de Pago */}
      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
        <h3 className="text-base font-semibold text-neutral-900">
          Confirmar pago por transferencia
        </h3>
        <p className="mt-1 text-xs text-neutral-600">
          Registra el pago como completado y descuenta definitivamente las unidades del stock físico.
        </p>

        {confirmState?.error && (
          <div
            className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            role="alert"
          >
            {confirmState.error}
          </div>
        )}

        {confirmState?.success && (
          <div
            className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
            role="status"
          >
            {confirmState.status === "already_paid"
              ? "El pedido ya se encontraba pagado."
              : "Pago confirmado exitosamente."}
          </div>
        )}

        <form action={confirmFormAction} className="mt-4 space-y-4">
          <input type="hidden" name="orderId" value={orderId} />

          <div>
            <label
              htmlFor="transferReference"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Referencia de transferencia (opcional)
            </label>
            <input
              id="transferReference"
              name="transferReference"
              type="text"
              maxLength={100}
              placeholder="Ej: TXN-984214, Comprobante WhatsApp"
              disabled={confirmPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={confirmPending || cancelPending}
            className="inline-flex w-full items-center justify-center rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            {confirmPending ? "Confirmando pago..." : "Confirmar pago"}
          </button>
        </form>
      </div>

      {/* Formulario de Cancelación */}
      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
        <h3 className="text-base font-semibold text-neutral-900">Cancelar pedido</h3>
        <p className="mt-1 text-xs text-neutral-600">
          Cancela el pedido y libera inmediatamente el stock reservado de nuevo a disponibilidad.
        </p>

        {cancelState?.error && (
          <div
            className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            role="alert"
          >
            {cancelState.error}
          </div>
        )}

        {cancelState?.success && (
          <div
            className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
            role="status"
          >
            {cancelState.status === "already_cancelled"
              ? "El pedido ya se encontraba cancelado."
              : "Pedido cancelado y stock liberado."}
          </div>
        )}

        <form
          action={cancelFormAction}
          onSubmit={handleCancelSubmit}
          className="mt-4 space-y-4"
        >
          <input type="hidden" name="orderId" value={orderId} />

          <div>
            <label
              htmlFor="reason"
              className="block text-xs font-medium uppercase tracking-wider text-neutral-700"
            >
              Motivo de cancelación (opcional)
            </label>
            <input
              id="reason"
              name="reason"
              type="text"
              maxLength={300}
              placeholder="Ej: Plazo de pago expirado, comprobante inválido"
              disabled={cancelPending}
              className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={confirmPending || cancelPending}
            className="inline-flex w-full items-center justify-center rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-red-500 disabled:opacity-50"
          >
            {cancelPending ? "Cancelando pedido..." : "Cancelar pedido"}
          </button>
        </form>
      </div>
    </div>
  );
}
