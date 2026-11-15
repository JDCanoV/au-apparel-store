"use client";

import { useActionState } from "react";

import {
  checkGiftCardBalanceAction,
  type GiftCardBalanceActionState,
} from "@/actions/gift-card-balance";
import type { GiftCardsMessages } from "@/lib/i18n/messages/gift-cards";

interface BalanceFormProps {
  t: GiftCardsMessages["balance"];
}

const initialState: GiftCardBalanceActionState = {
  code: "",
  error: null,
  result: null,
};

export function GiftCardBalanceForm({ t }: BalanceFormProps) {
  const [state, formAction, isPending] = useActionState(
    checkGiftCardBalanceAction,
    initialState,
  );

  return (
    <div className="w-full">
      <form action={formAction} className="space-y-4">
        <div>
          <label
            htmlFor="gift-card-code"
            className="block text-xs font-medium uppercase tracking-wider text-ink"
          >
            {t.codeLabel}
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <input
                id="gift-card-code"
                name="code"
                type="text"
                defaultValue={state.code ?? ""}
                placeholder={t.codePlaceholder}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="gift-card-code-help"
                className="w-full min-h-[44px] rounded-md border border-line bg-white px-4 py-3 text-xs uppercase tracking-widest text-ink transition-colors placeholder:text-muted/60 placeholder:normal-case focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md bg-brand px-6 py-3 text-xs font-medium uppercase tracking-wider text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60"
            >
              {isPending ? t.submittingButton : t.submitButton}
            </button>
          </div>
          <p id="gift-card-code-help" className="mt-2 text-[11px] text-muted">
            {t.codeHelp}
          </p>
        </div>
      </form>

      {/* Error message */}
      {state.error && (
        <div
          role="alert"
          className="mt-6 rounded-md border border-line bg-surface p-4 text-center text-xs text-ink"
        >
          <p>{state.error}</p>
        </div>
      )}

      {/* Balance result */}
      {state.result && (
        <div className="mt-6">
          {state.result.status === "void" ? (
            <div
              role="status"
              className="rounded-md border border-line bg-surface p-6 text-center text-xs text-muted"
            >
              <p className="font-medium text-ink">{state.result.notice}</p>
            </div>
          ) : (
            <div
              role="status"
              className="space-y-6 rounded-md border border-line bg-white p-6 shadow-xs sm:p-8"
            >
              <div className="flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    {t.cardTitle}
                  </span>
                  <p className="font-mono text-sm font-medium tracking-widest text-ink sm:text-base">
                    {state.result.code}
                  </p>
                </div>
                <div>
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium uppercase tracking-wider ${
                      state.result.status === "active"
                        ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                        : state.result.status === "zero_balance"
                          ? "border border-line bg-surface text-muted"
                          : "border border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {state.result.statusLabel}
                  </span>
                </div>
              </div>

              {/* Saldo disponible */}
              <div className="text-center sm:text-left">
                <span className="text-xs uppercase tracking-wider text-muted">
                  {t.availableBalance}
                </span>
                <p className="mt-1 font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                  {state.result.availableFormatted}
                </p>
              </div>

              {/* Info adicional: Monto inicial y Vencimiento */}
              <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-muted">
                    {t.initialAmount}
                  </span>
                  <p className="mt-0.5 text-xs font-medium text-ink">
                    {state.result.initialFormatted}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-muted">
                    {t.expiryDate}
                  </span>
                  <p className="mt-0.5 text-xs font-medium text-ink">
                    {state.result.expiresFormatted}
                  </p>
                </div>
              </div>

              {/* Mensaje de aviso de sin saldo o vencida si aplica */}
              {state.result.notice && (
                <div className="rounded border border-line bg-surface p-3 text-center text-xs text-muted">
                  {state.result.notice}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
