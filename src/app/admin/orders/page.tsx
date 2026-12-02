import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { adminOrdersMessages, type AdminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = adminOrdersMessages[locale].orders;
  return {
    title: `${t.title} | Admin`,
  };
}

const statusParamSchema = z
  .enum(["pending", "paid", "cancelled", "all"])
  .catch("pending");

type StatusFilter = z.infer<typeof statusParamSchema>;

function formatSydneyDateTime(date: Date | null, locale: Locale) {
  if (!date) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

function formatSydneyExpiry(
  date: Date | null,
  status: string,
  locale: Locale,
  t: AdminOrdersMessages["orders"],
) {
  if (status === "paid") return t.expiry.paid;
  if (status === "cancelled") return t.expiry.cancelled;
  if (!date) return t.expiry.none;

  const isPast = new Date(date).getTime() < Date.now();
  const formatted = new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));

  return isPast ? `${formatted} ${t.expiry.expiredSuffix}` : formatted;
}

function renderShippingBadge(
  shippingMethod: string | null,
  t: AdminOrdersMessages["orders"],
) {
  if (shippingMethod === "pickup") {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 border border-sky-200">
        {t.badges.pickup}
      </span>
    );
  }
  if (shippingMethod === "express") {
    return (
      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800 border border-indigo-200">
        {t.badges.express}
      </span>
    );
  }
  return null;
}

function renderStatusBadge(
  status: string,
  paymentMethod: string,
  t: AdminOrdersMessages["orders"],
) {
  if (paymentMethod === "gift_card") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
        {t.badges.paidWithGiftCard}
      </span>
    );
  }
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
          {t.badges.pending}
        </span>
      );
    case "paid":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
          {t.badges.paid}
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 border border-red-300">
          {t.badges.cancelled}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-ink border border-line">
          {status}
        </span>
      );
  }
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminOrdersMessages[locale].orders;

  const resolvedParams = await searchParams;
  const rawStatus = typeof resolvedParams.status === "string" ? resolvedParams.status : undefined;
  const currentFilter = statusParamSchema.parse(rawStatus);

  const filterTabs: Array<{ label: string; value: StatusFilter }> = [
    { label: t.filters.pending, value: "pending" },
    { label: t.filters.paid, value: "paid" },
    { label: t.filters.cancelled, value: "cancelled" },
    { label: t.filters.all, value: "all" },
  ];

  const db = getDb();

  const orderRows =
    currentFilter === "all"
      ? await db
          .select()
          .from(orders)
          .orderBy(desc(orders.created_at))
          .limit(100)
      : await db
          .select()
          .from(orders)
          .where(eq(orders.payment_status, currentFilter))
          .orderBy(desc(orders.created_at))
          .limit(100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-display font-medium text-ink">
            {t.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t.subtitle}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {filterTabs.map((tab) => {
          const isActive = currentFilter === tab.value;
          return (
            <Link
              key={tab.value}
              href={`/admin/orders?status=${tab.value}`}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors min-h-[36px] inline-flex items-center justify-center ${
                isActive
                  ? "bg-brand text-white shadow-xs"
                  : "bg-surface text-ink hover:bg-neutral-200 border border-line"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Orders Content */}
      {orderRows.length === 0 ? (
        <div className="rounded-lg border border-line bg-white p-8 text-center text-sm text-muted">
          {format(t.empty, { status: currentFilter })}
        </div>
      ) : (
        <>
          {/* Mobile view: Stacked Cards (< md) */}
          <div className="space-y-4 md:hidden">
            {orderRows.map((order) => {
              const orderRef = order.order_ref ?? order.id.slice(0, 8);
              const clientName = order.customer_name || order.email || order.phone || "—";
              const contactLine = order.customer_name ? (order.email ?? order.phone) : null;
              const formattedDate = formatSydneyDateTime(order.placed_at ?? order.created_at, locale);
              const formattedExpiry = formatSydneyExpiry(order.expires_at, order.payment_status, locale, t);
              const grandTotalCents = Number(order.grand_total_cents);
              const giftCardTotalCents = Number(order.gift_card_total_cents ?? 0);
              const toTransferCents = Math.max(0, grandTotalCents - giftCardTotalCents);
              const formattedTotal = formatAud(grandTotalCents);

              return (
                <div
                  key={order.id}
                  className="rounded-lg border border-line bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-mono text-sm font-semibold text-brand hover:underline"
                      >
                        {orderRef}
                      </Link>
                      {renderShippingBadge(order.shipping_method, t)}
                    </div>
                    {renderStatusBadge(order.payment_status, order.payment_method, t)}
                  </div>

                  <div className="text-xs space-y-1">
                    <div className="font-medium text-ink">{clientName}</div>
                    {contactLine && (
                      <div className="text-muted">{contactLine}</div>
                    )}
                    <div className="text-muted">
                      {t.table.date}: {formattedDate}
                    </div>
                    <div className="text-muted">
                      {t.table.expires}: <span className="font-mono">{formattedExpiry}</span>
                    </div>
                  </div>

                  <div className="border-t border-line pt-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-ink">
                        {formattedTotal}
                      </span>
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="inline-flex items-center text-xs font-medium text-brand hover:underline min-h-[44px]"
                      >
                        {t.viewDetails}
                      </Link>
                    </div>
                    {giftCardTotalCents > 0 && (
                      <div className="text-xs text-muted space-y-0.5">
                        <div>
                          {t.table.giftCardCovered}: -{formatAud(giftCardTotalCents)}
                        </div>
                        {order.payment_method !== "gift_card" && toTransferCents > 0 && (
                          <div className="font-medium text-brand">
                            {t.table.toTransfer}: {formatAud(toTransferCents)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop view: Table (>= md) */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
            <table className="min-w-full divide-y divide-line text-left text-sm">
              <thead className="bg-surface text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {t.table.order}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.table.date}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.table.customer}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.table.total}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.table.status}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.table.expires}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {t.table.action}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-white">
                {orderRows.map((order) => {
                  const orderRef = order.order_ref ?? order.id.slice(0, 8);
                  const clientName = order.customer_name || order.email || order.phone || "—";
                  const contactLine = order.customer_name ? (order.email ?? order.phone) : null;
                  const formattedDate = formatSydneyDateTime(order.placed_at ?? order.created_at, locale);
                  const formattedExpiry = formatSydneyExpiry(order.expires_at, order.payment_status, locale, t);
                  const grandTotalCents = Number(order.grand_total_cents);
                  const giftCardTotalCents = Number(order.gift_card_total_cents ?? 0);
                  const toTransferCents = Math.max(0, grandTotalCents - giftCardTotalCents);
                  const formattedTotal = formatAud(grandTotalCents);

                  return (
                    <tr key={order.id} className="hover:bg-surface/50 transition-colors">
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-ink">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="text-brand hover:underline"
                          >
                            {orderRef}
                          </Link>
                          {renderShippingBadge(order.shipping_method, t)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">
                        {formattedDate}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{clientName}</div>
                        {contactLine && (
                          <div className="text-xs text-muted">{contactLine}</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink">
                        <div className="font-medium">{formattedTotal}</div>
                        {giftCardTotalCents > 0 && (
                          <div className="text-xs text-muted">
                            <div>
                              {t.table.giftCardCovered}: -{formatAud(giftCardTotalCents)}
                            </div>
                            {order.payment_method !== "gift_card" && toTransferCents > 0 && (
                              <div className="font-medium text-brand">
                                {t.table.toTransfer}: {formatAud(toTransferCents)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {renderStatusBadge(order.payment_status, order.payment_method, t)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted font-mono">
                        {formattedExpiry}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="font-medium text-brand hover:underline inline-flex items-center min-h-[44px]"
                        >
                          {t.viewDetails}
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
  );
}
