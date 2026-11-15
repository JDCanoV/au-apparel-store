import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import {
  GiftCardMobileList,
  GiftCardStatusBadge,
  IssueGiftCardForm,
} from "@/components/admin/GiftCardComponents";
import {
  formatSydneyDate,
  maskGiftCardCode,
} from "@/lib/gift-card-display";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { giftCardAvailableCents, listGiftCards } from "@/lib/gift-cards";
import { adminGiftCardsMessages } from "@/lib/i18n/messages/admin-gift-cards";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";

export const dynamic = "force-dynamic";

const filterParamSchema = z
  .enum(["active", "void", "all"])
  .catch("active");

type FilterValue = z.infer<typeof filterParamSchema>;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminGiftCardsMessages[locale];
  return {
    title: t.meta.listTitle,
  };
}

export default async function AdminGiftCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminGiftCardsMessages[locale];

  const resolvedParams = await searchParams;
  const rawStatus =
    typeof resolvedParams.status === "string"
      ? resolvedParams.status
      : undefined;
  const currentFilter: FilterValue = filterParamSchema.parse(rawStatus);

  const db = getDb();
  const cards =
    currentFilter === "all"
      ? await listGiftCards(db)
      : await listGiftCards(db, { status: currentFilter });

  const filterTabs: Array<{ label: string; value: FilterValue }> = [
    { label: t.list.filters.active, value: "active" },
    { label: t.list.filters.void, value: "void" },
    { label: t.list.filters.all, value: "all" },
  ];

  return (
    <div className="space-y-8">
      {/* Encabezado */}
      <div className="border-b border-line pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-ink font-display">
          {t.list.title}
        </h1>
        <p className="mt-1 text-sm text-muted">{t.list.description}</p>
      </div>

      {/* Formulario Nueva Tarjeta */}
      <IssueGiftCardForm t={t} />

      {/* Lista de Tarjetas */}
      <div className="space-y-4">
        {/* Pestañas de filtros */}
        <div className="flex flex-wrap gap-2 border-b border-line pb-3">
          {filterTabs.map((tab) => {
            const isActive = currentFilter === tab.value;
            return (
              <Link
                key={tab.value}
                href={`/admin/gift-cards?status=${tab.value}`}
                className={`inline-flex min-h-[38px] items-center justify-center rounded-md px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
                  isActive
                    ? "bg-brand text-white shadow-xs"
                    : "border border-line bg-surface text-ink hover:border-brand/40"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        {cards.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface/50 p-8 text-center text-sm text-muted">
            {t.list.empty}
          </div>
        ) : (
          <>
            {/* Vista móvil: tarjetas apiladas */}
            <GiftCardMobileList cards={cards} locale={locale} t={t} />

            {/* Vista desktop: tabla */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
              <table className="min-w-full divide-y divide-line text-left text-xs">
                <thead className="bg-surface text-muted uppercase tracking-wider font-semibold">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {t.list.table.code}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.list.table.recipient}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      {t.list.table.initial}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      {t.list.table.available}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.list.table.expires}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.list.table.status}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      <span className="sr-only">{t.list.table.actions}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {cards.map((card) => {
                    const available = giftCardAvailableCents(card);
                    const masked = maskGiftCardCode(card.code);

                    return (
                      <tr
                        key={card.id}
                        className="transition-colors hover:bg-surface/50"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-ink">
                          <Link
                            href={`/admin/gift-cards/${card.id}`}
                            className="hover:text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-xs"
                          >
                            {masked}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-ink font-medium">
                          {card.recipient_name || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-muted">
                          {formatAud(card.initial_cents)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-ink">
                          {formatAud(available)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted">
                          {formatSydneyDate(card.expires_at, locale)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <GiftCardStatusBadge card={card} t={t} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <Link
                            href={`/admin/gift-cards/${card.id}`}
                            className="inline-flex min-h-[36px] items-center text-xs font-semibold text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-xs"
                          >
                            {t.list.viewDetail} →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
