"use client";

import { useActionState, useState } from "react";
import Link from "next/link";

import {
  issueGiftCardAction,
  voidGiftCardAction,
  type IssueGiftCardActionState,
  type VoidGiftCardActionState,
} from "@/actions/admin-gift-cards";
import type { GiftCard } from "@/lib/db/schema";
import {
  GIFT_CARD_AMOUNTS_CENTS,
  giftCardAvailableCents,
  type GiftCardAmountCents,
} from "@/lib/gift-cards";
import type { Locale } from "@/lib/i18n/config";
import type { AdminGiftCardsMessages } from "@/lib/i18n/messages/admin-gift-cards";
import { formatAud } from "@/lib/money";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export type GiftCardDisplayStatus = "active" | "depleted" | "expired" | "void";

export function getGiftCardDisplayStatus(
  card: Pick<
    GiftCard,
    "status" | "balance_cents" | "reserved_cents" | "expires_at"
  >,
  now: Date = new Date(),
): GiftCardDisplayStatus {
  if (card.status === "void") return "void";
  if (new Date(card.expires_at).getTime() <= now.getTime()) return "expired";
  if (card.balance_cents <= 0 || giftCardAvailableCents(card) <= 0) {
    return "depleted";
  }
  return "active";
}

export function maskGiftCardCode(code: string): string {
  const last4 = code.length >= 4 ? code.slice(-4) : code;
  return `****-****-****-${last4}`;
}

export function formatSydneyDateTime(
  date: Date | string | null,
  locale: Locale,
): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

export function formatSydneyDate(
  date: Date | string | null,
  locale: Locale,
): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "medium",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

// ---------------------------------------------------------------------------
// 1. Status Badge
// ---------------------------------------------------------------------------

export function GiftCardStatusBadge({
  card,
  t,
}: {
  card: Pick<
    GiftCard,
    "status" | "balance_cents" | "reserved_cents" | "expires_at"
  >;
  t: AdminGiftCardsMessages;
}) {
  const displayStatus = getGiftCardDisplayStatus(card);

  switch (displayStatus) {
    case "active":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
          {t.statusBadges.active}
        </span>
      );
    case "depleted":
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted border border-line">
          {t.statusBadges.depleted}
        </span>
      );
    case "expired":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
          {t.statusBadges.expired}
        </span>
      );
    case "void":
      return (
        <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 border border-red-200">
          {t.statusBadges.void}
        </span>
      );
  }
}

// ---------------------------------------------------------------------------
// 2. Issue Gift Card Form
// ---------------------------------------------------------------------------

interface IssueGiftCardFormProps {
  t: AdminGiftCardsMessages;
}

export function IssueGiftCardForm({ t }: IssueGiftCardFormProps) {
  const [selectedAmount, setSelectedAmount] = useState<GiftCardAmountCents>(
    GIFT_CARD_AMOUNTS_CENTS[1], // $50 default
  );
  const [showNote, setShowNote] = useState(false);

  const [state, formAction, isPending] = useActionState<
    IssueGiftCardActionState,
    FormData
  >(issueGiftCardAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-5 sm:p-6 shadow-xs">
      <div className="border-b border-line pb-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {t.issueForm.title}
        </h2>
        <p className="mt-1 text-xs text-muted">{t.issueForm.description}</p>
      </div>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        {/* Montos fijos como radios grandes */}
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-muted mb-2">
            {t.issueForm.amountLabel}
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {GIFT_CARD_AMOUNTS_CENTS.map((amount) => {
              const isChecked = selectedAmount === amount;
              return (
                <label
                  key={amount}
                  className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-md border text-center transition-colors ${
                    isChecked
                      ? "border-brand bg-brand/5 text-brand font-semibold ring-1 ring-brand"
                      : "border-line bg-white text-ink hover:border-brand/50 font-medium"
                  }`}
                >
                  <input
                    type="radio"
                    name="amountCents"
                    value={amount}
                    checked={isChecked}
                    onChange={() => setSelectedAmount(amount)}
                    className="sr-only"
                    disabled={isPending}
                  />
                  <span className="text-base sm:text-lg">{formatAud(amount)}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Para quién es */}
          <div>
            <label
              htmlFor="recipientName"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.issueForm.recipientNameLabel}
            </label>
            <input
              id="recipientName"
              name="recipientName"
              type="text"
              maxLength={80}
              placeholder={t.issueForm.recipientNamePlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          {/* WhatsApp de quien la recibe */}
          <div>
            <label
              htmlFor="recipientContact"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.issueForm.recipientContactLabel}
            </label>
            <input
              id="recipientContact"
              name="recipientContact"
              type="tel"
              placeholder={t.issueForm.recipientContactPlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
            <p className="mt-1 text-[11px] text-muted">
              {t.issueForm.recipientContactHelp}
            </p>
          </div>
        </div>

        {/* Nota interna (plegada) */}
        <div>
          {!showNote ? (
            <button
              type="button"
              onClick={() => setShowNote(true)}
              className="inline-flex min-h-[44px] items-center text-xs font-medium text-brand hover:underline cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-sm"
            >
              + {t.issueForm.internalNoteToggle}
            </button>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="note"
                  className="block text-xs font-medium uppercase tracking-wider text-muted"
                >
                  {t.issueForm.internalNoteLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setShowNote(false)}
                  className="text-xs text-muted hover:text-ink cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <textarea
                id="note"
                name="note"
                rows={2}
                maxLength={200}
                placeholder={t.issueForm.internalNotePlaceholder}
                disabled={isPending}
                className="block w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
              />
            </div>
          )}
        </div>

        <div>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {isPending
              ? t.issueForm.submittingButton
              : t.issueForm.submitButton}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Copy Code Button
// ---------------------------------------------------------------------------

export function CopyCodeButton({
  code,
  t,
}: {
  code: string;
  t: AdminGiftCardsMessages;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Clipboard copy failed", e);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-brand bg-white px-4 py-2 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
      aria-label={t.detail.copyCode}
    >
      {copied ? (
        <>
          <svg
            className="h-4 w-4 text-emerald-600"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4.5 12.75l6 6 9-13.5"
            />
          </svg>
          <span className="text-emerald-700">{t.detail.codeCopied}</span>
        </>
      ) : (
        <>
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75"
            />
          </svg>
          <span>{t.detail.copyCode}</span>
        </>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// 4. Void Gift Card Form
// ---------------------------------------------------------------------------

interface VoidGiftCardFormProps {
  cardId: string;
  isAlreadyVoided: boolean;
  voidedAt?: Date | string | null;
  locale: Locale;
  t: AdminGiftCardsMessages;
}

export function VoidGiftCardForm({
  cardId,
  isAlreadyVoided,
  voidedAt,
  locale,
  t,
}: VoidGiftCardFormProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [state, formAction, isPending] = useActionState<
    VoidGiftCardActionState,
    FormData
  >(voidGiftCardAction, null);

  if (isAlreadyVoided) {
    return (
      <div className="rounded-lg border border-line bg-surface p-5 sm:p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t.detail.voidSection.alreadyVoidedBadge}
        </h3>
        {voidedAt && (
          <p className="mt-1 text-xs text-muted">
            {formatSydneyDateTime(voidedAt, locale)}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-red-200 bg-white p-5 sm:p-6 shadow-xs">
      <div className="border-b border-red-100 pb-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-red-800">
          {t.detail.voidSection.title}
        </h3>
        <p className="mt-1 text-xs text-muted">
          {t.detail.voidSection.description}
        </p>
      </div>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="id" value={cardId} />

        <div>
          <label
            htmlFor="void-note"
            className="block text-xs font-medium uppercase tracking-wider text-muted"
          >
            {t.detail.voidSection.reasonLabel}
          </label>
          <input
            id="void-note"
            name="note"
            type="text"
            maxLength={200}
            placeholder={t.detail.voidSection.reasonPlaceholder}
            disabled={isPending}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        {!showConfirm ? (
          <div>
            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              disabled={isPending}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 shadow-xs hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
            >
              {t.detail.voidSection.confirmButton}
            </button>
          </div>
        ) : (
          <div className="rounded-md border border-red-200 bg-red-50/70 p-4 space-y-3">
            <p className="text-xs font-medium text-red-900">
              {t.detail.voidSection.confirmWarning}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                {isPending
                  ? t.detail.voidSection.confirmingButton
                  : t.detail.voidSection.confirmButton}
              </button>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={isPending}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-semibold text-ink shadow-xs hover:bg-surface cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {locale === "es" ? "Cancelar" : "Cancel"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Mobile Cards List
// ---------------------------------------------------------------------------

export function GiftCardMobileList({
  cards,
  locale,
  t,
}: {
  cards: GiftCard[];
  locale: Locale;
  t: AdminGiftCardsMessages;
}) {
  return (
    <div className="space-y-3 md:hidden">
      {cards.map((card) => {
        const available = giftCardAvailableCents(card);
        const maskedCode = maskGiftCardCode(card.code);

        return (
          <Link
            key={card.id}
            href={`/admin/gift-cards/${card.id}`}
            className="block rounded-lg border border-line bg-white p-4 shadow-xs transition-colors hover:border-brand/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-ink">
                {maskedCode}
              </span>
              <GiftCardStatusBadge card={card} t={t} />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-muted block text-[11px] uppercase tracking-wider">
                  {t.list.table.recipient}
                </span>
                <span className="font-medium text-ink truncate block">
                  {card.recipient_name || "—"}
                </span>
              </div>
              <div className="text-right">
                <span className="text-muted block text-[11px] uppercase tracking-wider">
                  {t.list.table.available}
                </span>
                <span className="font-semibold text-ink">
                  {formatAud(available)}
                </span>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-line/60 pt-2 text-[11px] text-muted">
              <span>
                {t.list.table.initial}: {formatAud(card.initial_cents)}
              </span>
              <span>
                {t.list.table.expires}: {formatSydneyDate(card.expires_at, locale)}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
