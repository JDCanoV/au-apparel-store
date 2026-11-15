import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  CopyCodeButton,
  GiftCardStatusBadge,
  VoidGiftCardForm,
} from "@/components/admin/GiftCardComponents";
import {
  formatSydneyDate,
  formatSydneyDateTime,
} from "@/lib/gift-card-display";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import {
  getGiftCardWithTransactions,
  giftCardAvailableCents,
} from "@/lib/gift-cards";
import { format } from "@/lib/i18n/format";
import { adminGiftCardsMessages } from "@/lib/i18n/messages/admin-gift-cards";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminGiftCardsMessages[locale];
  return {
    title: t.meta.detailTitle,
  };
}

export default async function AdminGiftCardDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminGiftCardsMessages[locale];

  const { id } = await params;
  const db = getDb();
  const data = await getGiftCardWithTransactions(db, id);

  if (!data) {
    notFound();
  }

  const { card, transactions } = data;
  const availableCents = giftCardAvailableCents(card);
  const formattedExpiry = formatSydneyDate(card.expires_at, locale);

  // Mensaje para enviar por WhatsApp
  const whatsAppMessage = format(t.detail.whatsAppMessage, {
    amount: formatAud(availableCents),
    code: card.code,
    expires: formattedExpiry,
  });

  let whatsAppUrl = `https://wa.me/?text=${encodeURIComponent(whatsAppMessage)}`;
  if (card.recipient_contact && card.recipient_contact.replace(/\D/g, "").length > 0) {
    try {
      whatsAppUrl = buildWhatsAppLink(card.recipient_contact, whatsAppMessage);
    } catch {
      whatsAppUrl = `https://wa.me/?text=${encodeURIComponent(whatsAppMessage)}`;
    }
  }

  return (
    <div className="space-y-8">
      {/* Navegación de regreso y título */}
      <div className="space-y-2 border-b border-line pb-4">
        <Link
          href="/admin/gift-cards"
          className="inline-flex min-h-[36px] items-center text-xs font-semibold uppercase tracking-wider text-muted hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-xs"
        >
          {t.detail.backToList}
        </Link>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-ink font-display">
            {t.detail.title}
          </h1>
          <div>
            <GiftCardStatusBadge card={card} t={t} />
          </div>
        </div>
      </div>

      {/* Código COMPLETO grande con botón Copiar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-line bg-surface/50 p-6 shadow-xs">
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            {t.detail.codeLabel}
          </span>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tracking-widest text-ink select-all">
            {card.code}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CopyCodeButton code={card.code} t={t} />
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#20ba5a] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
          >
            {/* WhatsApp SVG Icon */}
            <svg
              className="h-4 w-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86.173.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.043.072.043.419-.101.824z" />
            </svg>
            <span>{t.detail.sendWhatsApp}</span>
          </a>
        </div>
      </div>

      {/* Tarjetas de Saldo y Resumen */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Saldo disponible */}
        <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            {t.detail.balances.available}
          </span>
          <div className="mt-2 text-2xl font-bold text-ink">
            {formatAud(availableCents)}
          </div>
        </div>

        {/* Saldo apartado si > 0 */}
        {card.reserved_cents > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
            <span className="block text-xs font-semibold uppercase tracking-wider text-amber-800">
              {t.detail.balances.reserved}
            </span>
            <div className="mt-2 text-2xl font-bold text-amber-900">
              {formatAud(card.reserved_cents)}
            </div>
          </div>
        )}

        {/* Monto inicial */}
        <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            {t.detail.balances.initial}
          </span>
          <div className="mt-2 text-2xl font-bold text-muted">
            {formatAud(card.initial_cents)}
          </div>
        </div>

        {/* Vencimiento */}
        <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            {t.detail.expiresLabel}
          </span>
          <div className="mt-2 text-lg font-semibold text-ink">
            {formattedExpiry}
          </div>
        </div>
      </div>

      {/* Datos del Destinatario y Nota */}
      <div className="rounded-lg border border-line bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted border-b border-line pb-3">
          {t.detail.recipientLabel}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="block text-xs font-medium uppercase tracking-wider text-muted">
              {t.detail.recipientLabel}
            </span>
            <span className="mt-1 block text-sm font-semibold text-ink">
              {card.recipient_name || t.detail.noRecipient}
            </span>
          </div>
          <div>
            <span className="block text-xs font-medium uppercase tracking-wider text-muted">
              {t.detail.whatsappLabel}
            </span>
            <span className="mt-1 block text-sm font-mono text-ink">
              {card.recipient_contact || "—"}
            </span>
          </div>
        </div>
        {card.note && (
          <div className="border-t border-line/60 pt-3">
            <span className="block text-xs font-medium uppercase tracking-wider text-muted">
              {t.detail.internalNote}
            </span>
            <p className="mt-1 text-sm text-ink bg-surface/50 p-3 rounded-md border border-line">
              {card.note}
            </p>
          </div>
        )}
      </div>

      {/* Historial de Movimientos */}
      <div className="rounded-lg border border-line bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted border-b border-line pb-3">
          {t.detail.historyTitle}
        </h2>

        {transactions.length === 0 ? (
          <p className="text-sm text-muted py-4">{t.detail.historyEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-left text-xs">
              <thead className="bg-surface text-muted uppercase tracking-wider font-semibold">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {t.detail.historyTable.date}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.detail.historyTable.type}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {t.detail.historyTable.amount}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {t.detail.historyTable.balanceAfter}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.detail.historyTable.order}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.detail.historyTable.note}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-white">
                {transactions.map((tx) => {
                  const typeLabel =
                    t.detail.txTypes[
                      tx.type as keyof typeof t.detail.txTypes
                    ] || tx.type;

                  return (
                    <tr
                      key={tx.id}
                      className="transition-colors hover:bg-surface/50"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-muted">
                        {formatSydneyDateTime(tx.created_at, locale)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">
                        {typeLabel}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-ink">
                        {formatAud(tx.amount_cents)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-ink">
                        {formatAud(tx.balance_after_cents)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {tx.order_id ? (
                          <Link
                            href={`/admin/orders/${tx.order_id}`}
                            className="font-mono text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-xs"
                          >
                            {tx.order_id.slice(0, 8)}…
                          </Link>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {tx.note || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sección Anular Tarjeta */}
      <VoidGiftCardForm
        cardId={card.id}
        isAlreadyVoided={card.status === "void"}
        voidedAt={card.voided_at}
        locale={locale}
        t={t}
      />
    </div>
  );
}
