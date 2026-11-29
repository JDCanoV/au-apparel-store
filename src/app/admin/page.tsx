import Link from "next/link";

import { requireAdmin } from "@/lib/auth/admin";
import {
  getAdminDashboardData,
  type PendingOrderItem,
} from "@/lib/admin-dashboard";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import {
  adminDashboardMessages,
  type AdminDashboardMessages,
} from "@/lib/i18n/messages/admin-dashboard";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = adminDashboardMessages[locale];
  return {
    title: `${t.title} | Admin`,
  };
}

function formatRelativeTime(date: Date | string, locale: Locale): string {
  const d = new Date(date);
  const now = Date.now();
  const diffSec = Math.round((d.getTime() - now) / 1000);
  const diffMin = Math.round(diffSec / 60);
  const diffHours = Math.round(diffMin / 60);
  const diffDays = Math.round(diffHours / 24);

  if (Math.abs(diffSec) < 60) {
    return locale === "es" ? "hace unos segundos" : "just now";
  }

  const rtf = new Intl.RelativeTimeFormat(
    locale === "es" ? "es" : "en-AU",
    { numeric: "auto" },
  );

  if (Math.abs(diffMin) < 60) {
    return rtf.format(diffMin, "minute");
  }
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, "hour");
  }
  return rtf.format(diffDays, "day");
}

function formatOrderTiming(
  order: PendingOrderItem,
  locale: Locale,
  t: AdminDashboardMessages["pendingOrders"],
): string {
  const createdAgo = formatRelativeTime(order.createdAt, locale);
  const createdText = format(t.createdAgo, { time: createdAgo });

  if (!order.expiresAt) {
    return createdText;
  }

  const expDate = new Date(order.expiresAt);
  const isPast = expDate.getTime() < Date.now();
  const formattedExpiry = new Intl.DateTimeFormat(
    locale === "es" ? "es" : "en-AU",
    {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Australia/Sydney",
    },
  ).format(expDate);

  const expiryText = isPast
    ? `${format(t.expiresAt, { time: formattedExpiry })} ${t.expiredSuffix}`
    : format(t.expiresAt, { time: formattedExpiry });

  return `${createdText} · ${expiryText}`;
}

export default async function AdminPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminDashboardMessages[locale];

  const {
    pendingOrdersCount,
    pendingOrders,
    lowStockVariants,
    metrics,
  } = await getAdminDashboardData();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-line pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          {t.sectionTitle}
        </p>
        <h1 className="mt-1 text-2xl font-display font-medium text-ink">
          {t.title}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {t.subtitle}
        </p>
      </div>

      {/* Row of 3 key numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.metrics.todaySales}
          </p>
          <p className="mt-2 text-2xl font-display font-medium text-ink">
            {formatAud(metrics.todaySalesCents)}
          </p>
        </div>

        <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.metrics.last7DaysSales}
          </p>
          <p className="mt-2 text-2xl font-display font-medium text-ink">
            {formatAud(metrics.last7DaysSalesCents)}
          </p>
        </div>

        <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t.metrics.activeProducts}
          </p>
          <p className="mt-2 text-2xl font-display font-medium text-ink">
            {metrics.activeProductsCount}
          </p>
        </div>
      </div>

      {/* Block 1: Orders to confirm */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-display font-medium text-ink">
              {t.pendingOrders.title}
            </h2>
            {pendingOrdersCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
                {format(t.pendingOrders.countBadge, {
                  count: pendingOrdersCount,
                })}
              </span>
            )}
          </div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center justify-center rounded-md border border-brand bg-white px-3 py-1.5 text-xs font-medium text-brand shadow-xs hover:bg-brand/5 focus:outline-none focus:ring-2 focus:ring-brand min-h-[44px] transition-colors"
          >
            {t.pendingOrders.viewAll}
          </Link>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface p-8 text-center text-sm text-muted">
            {t.pendingOrders.empty}
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="space-y-3 md:hidden">
              {pendingOrders.map((order) => {
                const orderRef = order.orderRef ?? order.id.slice(0, 8);
                const clientName = order.customerName || order.email || order.phone || "—";
                const contactLine = order.customerName ? (order.email ?? order.phone) : null;
                const timeInfo = formatOrderTiming(
                  order,
                  locale,
                  t.pendingOrders,
                );

                return (
                  <div
                    key={order.id}
                    className="rounded-lg border border-line bg-white p-4 shadow-xs space-y-2 hover:border-brand/40 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-mono text-sm font-semibold text-brand hover:underline min-h-[44px] inline-flex items-center"
                      >
                        {orderRef}
                      </Link>
                      <div className="text-right">
                        <span className="text-sm font-semibold text-ink">
                          {formatAud(
                            order.giftCardTotalCents > 0
                              ? order.toTransferCents
                              : order.grandTotalCents,
                          )}
                        </span>
                        {order.giftCardTotalCents > 0 && (
                          <span className="block text-[11px] text-muted">
                            ({formatAud(order.grandTotalCents)})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-xs space-y-0.5">
                      <p className="font-medium text-ink">{clientName}</p>
                      {contactLine && (
                        <p className="text-muted">{contactLine}</p>
                      )}
                      <p className="text-muted">{timeInfo}</p>
                    </div>

                    <div className="pt-2 border-t border-line flex justify-end">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="inline-flex items-center text-xs font-medium text-brand hover:underline min-h-[44px]"
                      >
                        {t.pendingOrders.review} →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
              <table className="min-w-full divide-y divide-line text-left text-sm">
                <thead className="bg-surface text-xs font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {t.pendingOrders.order}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.pendingOrders.customer}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.pendingOrders.total}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.pendingOrders.time}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      {t.pendingOrders.review}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {pendingOrders.map((order) => {
                    const orderRef = order.orderRef ?? order.id.slice(0, 8);
                    const clientName = order.customerName || order.email || order.phone || "—";
                    const contactLine = order.customerName ? (order.email ?? order.phone) : null;
                    const timeInfo = formatOrderTiming(
                      order,
                      locale,
                      t.pendingOrders,
                    );

                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-surface/50 transition-colors"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-ink">
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="text-brand hover:underline"
                          >
                            {orderRef}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">
                            {clientName}
                          </div>
                          {contactLine && (
                            <div className="text-xs text-muted">
                              {contactLine}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                          <div>
                            {formatAud(
                              order.giftCardTotalCents > 0
                                ? order.toTransferCents
                                : order.grandTotalCents,
                            )}
                          </div>
                          {order.giftCardTotalCents > 0 && (
                            <div className="text-xs text-muted font-normal">
                              ({formatAud(order.grandTotalCents)})
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                          {timeInfo}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="font-medium text-brand hover:underline inline-flex items-center min-h-[44px]"
                          >
                            {t.pendingOrders.review} →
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

      {/* Block 2: Stock */}
      <div className="space-y-4">
        <div className="border-b border-line pb-3">
          <h2 className="text-lg font-display font-medium text-ink">
            {t.stock.title}
          </h2>
        </div>

        {lowStockVariants.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface p-8 text-center text-sm text-muted">
            {t.stock.empty}
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="space-y-3 md:hidden">
              {lowStockVariants.map((item) => (
                <div
                  key={item.variantId}
                  className="rounded-lg border border-line bg-white p-4 shadow-xs space-y-2 hover:border-brand/40 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/admin/products/${item.productId}`}
                      className="text-sm font-medium text-ink hover:text-brand hover:underline min-h-[44px] inline-flex items-center"
                    >
                      {item.productTitle}
                    </Link>
                    {item.isSoldOut ? (
                      <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 border border-red-300">
                        {t.stock.soldOutBadge}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
                        {format(t.stock.lowStockBadge, {
                          count: item.stockAvailable,
                        })}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-muted">
                    {t.stock.variant}:{" "}
                    <span className="font-medium text-ink">
                      {item.variantTitle}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-line flex justify-end">
                    <Link
                      href={`/admin/products/${item.productId}`}
                      className="inline-flex items-center text-xs font-medium text-brand hover:underline min-h-[44px]"
                    >
                      {t.stock.edit} →
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
              <table className="min-w-full divide-y divide-line text-left text-sm">
                <thead className="bg-surface text-xs font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {t.stock.product}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.stock.variant}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t.stock.available}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      {t.stock.edit}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {lowStockVariants.map((item) => (
                    <tr
                      key={item.variantId}
                      className="hover:bg-surface/50 transition-colors"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                        <Link
                          href={`/admin/products/${item.productId}`}
                          className="text-ink hover:text-brand hover:underline"
                        >
                          {item.productTitle}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">
                        {item.variantTitle}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {item.isSoldOut ? (
                          <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 border border-red-300">
                            {t.stock.soldOutBadge}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
                            {format(t.stock.lowStockBadge, {
                              count: item.stockAvailable,
                            })}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                        <Link
                          href={`/admin/products/${item.productId}`}
                          className="font-medium text-brand hover:underline inline-flex items-center min-h-[44px]"
                        >
                          {t.stock.edit} →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
