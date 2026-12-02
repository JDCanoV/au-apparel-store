import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { OrderActions } from "@/components/admin/OrderActions";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import {
  orderAddresses,
  orderEvents,
  orderItems,
  orders,
  payments,
} from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { adminOrdersMessages, type AdminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import { getStoreSettings } from "@/lib/store-settings";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const locale = await getLocale();
  const t = adminOrdersMessages[locale].orders;
  return {
    title: `${t.title} | Admin`,
  };
}

const uuidSchema = z.string().uuid();

function formatSydneyDateTime(date: Date | null | string, locale: Locale) {
  if (!date) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

function renderStatusBadge(
  status: string,
  paymentMethod: string,
  t: AdminOrdersMessages["orders"],
) {
  if (paymentMethod === "gift_card") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-300">
        {t.badges.paidWithGiftCard}
      </span>
    );
  }
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-300">
          {t.badges.pending}
        </span>
      );
    case "paid":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-300">
          {t.badges.paid}
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-800 border border-red-300">
          {t.badges.cancelled}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink border border-line">
          {status}
        </span>
      );
  }
}

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const allMessages = adminOrdersMessages[locale];
  const t = allMessages.detail;
  const ordersT = allMessages.orders;

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const db = getDb();
  const settings = await getStoreSettings();

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, parsedId.data))
    .limit(1);

  if (!order) {
    notFound();
  }

  const [shippingAddress] = await db
    .select()
    .from(orderAddresses)
    .where(and(eq(orderAddresses.order_id, order.id), eq(orderAddresses.kind, "shipping")))
    .limit(1);

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.order_id, order.id));

  const events = await db
    .select()
    .from(orderEvents)
    .where(eq(orderEvents.order_id, order.id))
    .orderBy(desc(orderEvents.created_at));

  const orderPayments = await db
    .select()
    .from(payments)
    .where(eq(payments.order_id, order.id));

  const orderRef = order.order_ref ?? order.id.slice(0, 8);
  const grandTotalCents = Number(order.grand_total_cents);
  const giftCardTotalCents = Number(order.gift_card_total_cents ?? 0);
  const toTransferCents = Math.max(0, grandTotalCents - giftCardTotalCents);

  let whatsAppUrl: string | null = null;
  if (order.phone) {
    try {
      const defaultText = format(t.whatsappDefaultMessage, {
        name: order.customer_name ? ` ${order.customer_name}` : "",
        orderRef,
      });
      whatsAppUrl = buildWhatsAppLink(order.phone, defaultText);
    } catch {
      whatsAppUrl = null;
    }
  }

  return (
    <div className="space-y-8">
      {/* Header and Breadcrumbs */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <Link href="/admin" className="hover:text-brand transition-colors">
              {t.breadcrumbAdmin}
            </Link>
            <span>/</span>
            <Link href="/admin/orders" className="hover:text-brand transition-colors">
              {t.breadcrumbOrders}
            </Link>
            <span>/</span>
            <span className="font-mono text-ink font-medium">{orderRef}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-display font-medium text-ink">
              {format(t.title, { orderRef })}
            </h1>
            {renderStatusBadge(order.payment_status, order.payment_method, ordersT)}
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold border ${
                order.shipping_method === "pickup"
                  ? "bg-sky-50 text-sky-800 border-sky-300"
                  : order.shipping_method === "express"
                    ? "bg-indigo-50 text-indigo-800 border-indigo-300"
                    : "bg-surface text-ink border-line"
              }`}
            >
              {order.shipping_method === "pickup"
                ? t.delivery.pickup
                : order.shipping_method === "express"
                  ? t.delivery.express
                  : t.delivery.shipping}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {format(t.placedAt, {
              date: formatSydneyDateTime(order.placed_at ?? order.created_at, locale),
            })}
          </p>
        </div>

        <Link
          href="/admin/orders"
          className="self-start rounded-md border border-brand bg-white px-4 py-2 text-xs font-medium text-brand shadow-xs hover:bg-brand/5 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 min-h-[44px] inline-flex items-center transition-colors sm:self-auto"
        >
          {t.backLink}
        </Link>
      </div>

      {/* Action forms if pending */}
      {order.payment_status === "pending" && (
        <section aria-label={allMessages.actions.confirm.title}>
          <OrderActions
            orderId={order.id}
            t={allMessages.actions}
            toTransferCents={toTransferCents}
          />
        </section>
      )}

      {/* 2 columns on desktop (>= lg), stacked on mobile (< lg) */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Column: Items & Totals + Event History (7 cols on lg) */}
        <div className="space-y-8 lg:col-span-7">
          {/* Order Items & Totals */}
          <div className="rounded-lg border border-line bg-white shadow-xs">
            <div className="border-b border-line px-6 py-4">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
                {t.sections.items.title}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-left text-sm">
                <thead className="bg-surface text-xs font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    <th scope="col" className="px-6 py-3">
                      {t.sections.items.product}
                    </th>
                    <th scope="col" className="px-6 py-3">
                      {t.sections.items.sku}
                    </th>
                    <th scope="col" className="px-6 py-3 text-right">
                      {t.sections.items.unitPrice}
                    </th>
                    <th scope="col" className="px-6 py-3 text-center">
                      {t.sections.items.quantity}
                    </th>
                    <th scope="col" className="px-6 py-3 text-right">
                      {t.sections.items.total}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-6 py-4">
                        <div className="font-medium text-ink">{item.product_title}</div>
                        <div className="text-xs text-muted">{item.variant_title}</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-muted">
                        {item.sku}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right font-medium text-ink">
                        {formatAud(item.unit_price_cents)}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-center font-medium text-ink">
                        {item.quantity}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right font-semibold text-ink">
                        {formatAud(item.line_total_cents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="border-t border-line bg-surface/50 p-6">
              <div className="ml-auto max-w-xs space-y-2 text-sm">
                <div className="flex justify-between text-muted">
                  <span>{t.sections.items.subtotal}</span>
                  <span className="font-medium text-ink">
                    {formatAud(order.subtotal_cents)}
                  </span>
                </div>
                {order.discount_total_cents > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>{t.sections.items.discount}</span>
                    <span className="font-medium">
                      -{formatAud(order.discount_total_cents)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-muted">
                  <span>
                    {format(t.sections.items.shipping, {
                      method:
                        order.shipping_method === "pickup"
                          ? t.sections.items.shippingPickup
                          : order.shipping_method === "express"
                            ? t.sections.items.shippingExpress
                            : t.sections.items.shippingDefault,
                    })}
                  </span>
                  <span className="font-medium text-ink">
                    {formatAud(order.shipping_total_cents)}
                  </span>
                </div>
                <div className="border-t border-line pt-2 flex justify-between text-base font-bold text-ink">
                  <span>{t.sections.items.grandTotal}</span>
                  <span>{formatAud(order.grand_total_cents)}</span>
                </div>
                {giftCardTotalCents > 0 && (
                  <>
                    <div className="flex justify-between text-emerald-600">
                      <span>{t.sections.items.giftCard}</span>
                      <span className="font-medium">
                        -{formatAud(giftCardTotalCents)}
                      </span>
                    </div>
                    {order.payment_method !== "gift_card" && (
                      <div className="border-t border-line pt-2 flex justify-between font-bold text-ink">
                        <span>{t.sections.items.totalToTransfer}</span>
                        <span>{formatAud(toTransferCents)}</span>
                      </div>
                    )}
                  </>
                )}
                {settings?.gst_registered && (
                  <div className="flex justify-between text-xs text-muted">
                    <span>{t.sections.items.gstIncluded}</span>
                    <span>{formatAud(order.gst_total_cents)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Event History Timeline */}
          <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              {t.sections.events.title}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {t.sections.events.subtitle}
            </p>

            {events.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                {t.sections.events.empty}
              </p>
            ) : (
              <div className="mt-6 flow-root">
                <ul className="-mb-8">
                  {events.map((ev, idx) => {
                    const isLast = idx === events.length - 1;
                    const eventTitle =
                      ev.event_type in t.sections.events.types
                        ? t.sections.events.types[
                            ev.event_type as keyof typeof t.sections.events.types
                          ]
                        : ev.event_type;

                    return (
                      <li key={ev.id}>
                        <div className="relative pb-8">
                          {!isLast && (
                            <span
                              className="absolute left-4 top-4 -ml-px h-full w-0.5 bg-line"
                              aria-hidden="true"
                            />
                          )}
                          <div className="relative flex space-x-3">
                            <div>
                              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface ring-8 ring-white text-xs font-mono font-bold text-brand">
                                &bull;
                              </span>
                            </div>
                            <div className="flex min-w-0 flex-1 justify-between space-x-4 pt-1.5">
                              <div>
                                <p className="text-sm font-semibold text-ink">
                                  {eventTitle}
                                </p>
                                {ev.message && (
                                  <p className="mt-0.5 text-sm text-muted">
                                    {ev.message}
                                  </p>
                                )}
                                <p className="mt-1 text-xs text-muted">
                                  {format(t.sections.events.by, { author: ev.created_by })}
                                </p>
                              </div>
                              <div className="whitespace-nowrap text-right text-xs text-muted">
                                <time dateTime={new Date(ev.created_at).toISOString()}>
                                  {formatSydneyDateTime(ev.created_at, locale)}
                                </time>
                              </div>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar Column: Customer, Shipping, Payment (5 cols on lg) */}
        <div className="space-y-6 lg:col-span-5">
          {/* Customer Contact */}
          <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              {t.sections.customer.title}
            </h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{t.sections.customer.name}</dt>
                <dd className="font-medium text-ink mt-0.5">
                  {order.customer_name ?? t.sections.customer.notSpecified}
                </dd>
              </div>
              {order.email && (
                <div>
                  <dt className="text-xs text-muted">{t.sections.customer.email}</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`mailto:${order.email}`}
                      className="text-brand hover:underline font-medium"
                    >
                      {order.email}
                    </a>
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-muted">{t.sections.customer.phone}</dt>
                <dd className="mt-1">
                  {order.phone ? (
                    <div className="flex flex-col gap-2">
                      <span className="font-mono text-ink">{order.phone}</span>
                      {whatsAppUrl && (
                        <a
                          href={whatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 self-start rounded-md bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 border border-emerald-300 hover:bg-emerald-100 min-h-[36px]"
                        >
                          {t.sections.customer.openWhatsApp}
                        </a>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted">{t.sections.customer.notSpecified}</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          {/* Shipping Address (hidden for pickup orders) */}
          {order.shipping_method !== "pickup" && (
            <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
                {t.sections.shipping.title}
              </h2>
              {shippingAddress ? (
                <div className="mt-3 text-sm text-ink space-y-1">
                  <p className="font-medium">
                    {[shippingAddress.first_name, shippingAddress.last_name]
                      .filter(Boolean)
                      .join(" ")}
                  </p>
                  <p className="text-muted">{shippingAddress.line1}</p>
                  {shippingAddress.line2 && <p className="text-muted">{shippingAddress.line2}</p>}
                  <p className="text-muted">
                    {[
                      shippingAddress.suburb,
                      shippingAddress.city,
                      shippingAddress.state,
                      shippingAddress.postcode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  {shippingAddress.country && (
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted pt-1">
                      {shippingAddress.country === "AU" ? "Australia" : shippingAddress.country}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  {t.sections.shipping.notSpecified}
                </p>
              )}
            </div>
          )}

          {/* Payment Status & Details */}
          <div className="rounded-lg border border-line bg-white p-5 shadow-xs">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              {t.sections.payment.title}
            </h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{t.sections.payment.method}</dt>
                <dd className="font-medium text-ink mt-0.5">
                  {order.payment_method === "gift_card"
                    ? t.sections.payment.paidWithGiftCard
                    : giftCardTotalCents > 0
                      ? t.sections.payment.bankTransferWithGiftCard
                      : order.payment_method === "bank_transfer"
                        ? t.sections.payment.bankTransfer
                        : order.payment_method}
                </dd>
              </div>
              {giftCardTotalCents > 0 && (
                <>
                  <div>
                    <dt className="text-xs text-muted">
                      {t.sections.payment.giftCardCovered}
                    </dt>
                    <dd className="font-medium text-emerald-700 mt-0.5">
                      {formatAud(giftCardTotalCents)}
                    </dd>
                  </div>
                  {order.payment_method !== "gift_card" && (
                    <div>
                      <dt className="text-xs text-muted">
                        {t.sections.payment.amountToTransfer}
                      </dt>
                      <dd className="font-semibold text-brand mt-0.5">
                        {formatAud(toTransferCents)}
                      </dd>
                    </div>
                  )}
                </>
              )}
              <div>
                <dt className="text-xs text-muted">{t.sections.payment.expiresAt}</dt>
                <dd className="font-mono text-xs text-ink mt-0.5">
                  {formatSydneyDateTime(order.expires_at, locale)}
                </dd>
              </div>
              {order.payment_status === "paid" && (
                <div className="rounded-md bg-emerald-50 p-3 text-xs text-emerald-900 border border-emerald-200 space-y-1">
                  <p className="font-semibold">{t.sections.payment.confirmedBox.title}</p>
                  {orderPayments[0]?.confirmed_by && (
                    <p className="text-emerald-800">
                      {format(t.sections.payment.confirmedBox.adminId, {
                        id: orderPayments[0].confirmed_by,
                      })}
                    </p>
                  )}
                  {orderPayments[0]?.confirmed_at && (
                    <p className="text-emerald-800">
                      {format(t.sections.payment.confirmedBox.date, {
                        date: formatSydneyDateTime(orderPayments[0].confirmed_at, locale),
                      })}
                    </p>
                  )}
                  {orderPayments[0]?.transfer_reference && (
                    <p className="font-mono text-emerald-800">
                      {format(t.sections.payment.confirmedBox.ref, {
                        ref: orderPayments[0].transfer_reference,
                      })}
                    </p>
                  )}
                </div>
              )}
              {order.payment_status === "cancelled" && (
                <div className="rounded-md bg-red-50 p-3 text-xs text-red-900 border border-red-200 space-y-1">
                  <p className="font-semibold">{t.sections.payment.cancelledBox.title}</p>
                  {order.cancelled_at && (
                    <p className="text-red-800">
                      {format(t.sections.payment.cancelledBox.date, {
                        date: formatSydneyDateTime(order.cancelled_at, locale),
                      })}
                    </p>
                  )}
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
