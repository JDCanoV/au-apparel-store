"use client";

import { useActionState } from "react";

import {
  cancelOrderAction,
  confirmPaymentAction,
  type AdminOrderActionState,
} from "@/actions/admin-orders";
import { format } from "@/lib/i18n/format";
import type { AdminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { formatAud } from "@/lib/money";

interface OrderActionsProps {
  orderId: string;
  t: AdminOrdersMessages["actions"];
  toTransferCents?: number;
}

export function OrderActions({ orderId, t, toTransferCents }: OrderActionsProps) {
  const [confirmState, confirmFormAction, confirmPending] = useActionState<
    AdminOrderActionState,
    FormData
  >(confirmPaymentAction, null);

  const [cancelState, cancelFormAction, cancelPending] = useActionState<
    AdminOrderActionState,
    FormData
  >(cancelOrderAction, null);

  const handleCancelSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const ok = window.confirm(t.cancel.confirmPrompt);
    if (!ok) {
      e.preventDefault();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Confirm Bank Transfer Form */}
      <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
        <h3 className="text-base font-semibold text-ink">
          {t.confirm.title}
        </h3>
        <p className="mt-1 text-xs text-muted">
          {t.confirm.description}
        </p>

        {toTransferCents !== undefined && toTransferCents > 0 && (
          <p className="mt-2 text-xs font-semibold text-brand">
            {format(t.confirm.amountToConfirm, {
              amount: formatAud(toTransferCents),
            })}
          </p>
        )}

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
              ? t.confirm.successAlreadyPaid
              : t.confirm.successConfirmed}
          </div>
        )}

        <form action={confirmFormAction} className="mt-4 space-y-4">
          <input type="hidden" name="orderId" value={orderId} />

          <div>
            <label
              htmlFor="transferReference"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.confirm.refLabel}
            </label>
            <input
              id="transferReference"
              name="transferReference"
              type="text"
              maxLength={100}
              placeholder={t.confirm.refPlaceholder}
              disabled={confirmPending}
              className="mt-1 block w-full rounded-md border border-line px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={confirmPending || cancelPending}
            className="inline-flex w-full items-center justify-center rounded-md bg-brand px-4 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            {confirmPending ? t.confirm.submitting : t.confirm.submit}
          </button>
        </form>
      </div>

      {/* Cancel Order Form */}
      <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
        <h3 className="text-base font-semibold text-ink">
          {t.cancel.title}
        </h3>
        <p className="mt-1 text-xs text-muted">
          {t.cancel.description}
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
              ? t.cancel.successAlreadyCancelled
              : t.cancel.successCancelled}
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
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.cancel.reasonLabel}
            </label>
            <input
              id="reason"
              name="reason"
              type="text"
              maxLength={300}
              placeholder={t.cancel.reasonPlaceholder}
              disabled={cancelPending}
              className="mt-1 block w-full rounded-md border border-line px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={confirmPending || cancelPending}
            className="inline-flex w-full items-center justify-center rounded-md border border-red-600 bg-white px-4 py-3 text-sm font-medium text-red-700 shadow-xs transition-colors hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            {cancelPending ? t.cancel.submitting : t.cancel.submit}
          </button>
        </form>
      </div>
    </div>
  );
}
