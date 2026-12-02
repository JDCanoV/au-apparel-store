import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { orderAddresses, orderItems, orders, storeSettings } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { orderMessages, type OrderMessages } from "@/lib/i18n/messages/order";
import { format, getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const locale = await getLocale();
  const t = orderMessages[locale];
  if (!id || !UUID_REGEX.test(id)) {
    return { title: locale === "es" ? "Pedido" : "Order" };
  }
  const db = getDb();
  const [order] = await db
    .select({ order_ref: orders.order_ref })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  return {
    title: format(t.metaTitle, {
      orderRef: order?.order_ref ?? id.slice(0, 8),
    }),
  };
}

function statusInfo(status: string, statusDict: OrderMessages["status"]) {
  switch (status) {
    case "pending":
      return {
        text: statusDict.pending,
        color: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "paid":
      return {
        text: statusDict.paid,
        color: "bg-emerald-50 text-emerald-800 border-emerald-200",
      };
    case "cancelled":
      return {
        text: statusDict.cancelled,
        color: "bg-red-50 text-red-800 border-red-200",
      };
    case "refunded":
      return {
        text: statusDict.refunded,
        color: "bg-blue-50 text-blue-800 border-blue-200",
      };
    default:
      return {
        text: status,
        color: "bg-surface text-ink border-line",
      };
  }
}

function formatDeadline(
  date: Date | null,
  locale: Locale,
  t: OrderMessages,
) {
  if (!date) return t.bank.deadlineFallback;
  const intlLocale = locale === "es" ? "es-AU" : "en-AU";
  const formatted = new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(date);
  return `${formatted} ${t.bank.deadlineTimezone}`;
}

export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!id || !UUID_REGEX.test(id)) {
    notFound();
  }

  const locale = await getLocale();
  const t = orderMessages[locale];

  const db = getDb();

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  if (!order) {
    notFound();
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.order_id, order.id));

  const [shippingAddress] = await db
    .select()
    .from(orderAddresses)
    .where(and(eq(orderAddresses.order_id, order.id), eq(orderAddresses.kind, "shipping")))
    .limit(1);

  const [settings] = await db.select().from(storeSettings).limit(1);

  const currentStatus = statusInfo(order.payment_status, t.status);
  const whatsappNumber = settings?.whatsapp_number;
  const orderRef = order.order_ref ?? "—";
  const grandTotalCents = Number(order.grand_total_cents);
  const giftCardTotalCents = Number(order.gift_card_total_cents ?? 0);
  const toTransferCents = Math.max(0, grandTotalCents - giftCardTotalCents);

  const isFullyPaidByGiftCard =
    order.payment_method === "gift_card" ||
    (order.payment_status === "paid" && giftCardTotalCents >= grandTotalCents);

  const formattedTotal = formatAud(grandTotalCents);
  const formattedTransfer = formatAud(toTransferCents);

  const whatsappMessage = format(t.whatsapp.messageTemplate, {
    orderRef,
    total: formattedTransfer,
  });
  const whatsappUrl =
    whatsappNumber && !isFullyPaidByGiftCard
      ? buildWhatsAppLink(whatsappNumber, whatsappMessage)
      : null;

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-4">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-xl uppercase tracking-wider text-ink sm:text-2xl font-medium">
              {format(t.title, { orderRef })}
            </h1>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${currentStatus.color}`}
            >
              {currentStatus.text}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            {format(t.thankYou, {
              customerName: order.customer_name ? `, ${order.customer_name}` : "",
            })}
          </p>
        </div>
        <Link
          href="/shop"
          className="self-start text-xs font-medium uppercase tracking-wider text-muted hover:text-ink underline decoration-line underline-offset-4 transition sm:self-auto min-h-[44px] flex items-center"
        >
          {t.backToShop}
        </Link>
      </div>

      {/* Tarjeta destacada con los datos bancarios y la referencia */}
      {!isFullyPaidByGiftCard && order.payment_status === "pending" && (
        <div className="rounded-lg border border-line bg-surface/50 p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-ink">
              {t.bank.title}
            </h2>
            <p className="mt-1 text-sm text-muted leading-relaxed">
              {t.bank.subtitle}
            </p>
          </div>

          <div className="rounded-md border border-line bg-white p-5 space-y-4">
            <div className="rounded-md border border-brand/20 bg-brand/5 p-4">
              <div className="flex flex-col sm:flex-row sm:items-baseline gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                  {t.bank.requiredReference}:
                </span>
                <span className="font-mono text-lg font-bold text-ink">
                  {orderRef}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {t.bank.requiredReferenceNotice}
              </p>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2 pt-1">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t.bank.accountHolder}
                </dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {settings?.bank_account_name ?? "AU Apparel Pty Ltd"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t.bank.bsb}
                </dt>
                <dd className="mt-0.5 font-mono font-medium text-ink">
                  {settings?.bank_bsb ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t.bank.accountNumber}
                </dt>
                <dd className="mt-0.5 font-mono font-medium text-ink">
                  {settings?.bank_account_number ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t.bank.payId}
                </dt>
                <dd className="mt-0.5 font-mono font-medium text-ink">
                  {settings?.bank_payid ?? "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t.bank.exactAmount}
                </dt>
                <dd className="mt-0.5 text-base font-semibold text-ink">
                  {formattedTransfer} AUD
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t.bank.deadline}
                </dt>
                <dd className="mt-0.5 font-medium text-red-700">
                  {formatDeadline(order.expires_at, locale, t)}
                </dd>
              </div>
              {settings?.bank_transfer_instructions && (
                <div className="sm:col-span-2 border-t border-line pt-3">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    {t.bank.instructions}
                  </dt>
                  <dd className="mt-1 text-xs text-ink whitespace-pre-line leading-relaxed">
                    {settings.bank_transfer_instructions}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Botón WhatsApp verde */}
          {whatsappUrl && (
            <div className="space-y-2 pt-1">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-center text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>{t.whatsapp.button}</span>
              </a>
              <p className="text-center text-xs text-muted">
                {t.whatsapp.notice}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Resumen de items y totales con GST */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-ink">
            {t.items.title}
          </h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-white">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-4 p-4 text-sm"
              >
                <div>
                  <p className="font-medium text-ink">{item.product_title}</p>
                  <p className="text-xs text-muted mt-0.5">
                    {item.variant_title} · {t.items.sku}: {item.sku} · {item.quantity}{" "}
                    {item.quantity === 1 ? t.items.unit : t.items.units}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium text-ink">
                    {formatAud(item.line_total_cents)}
                  </p>
                  <p className="text-xs text-muted">
                    {formatAud(item.unit_price_cents)} {t.items.each}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-ink">
            {t.totals.title}
          </h2>
          <div className="space-y-2.5 rounded-lg border border-line bg-white p-5 text-sm">
            <div className="flex justify-between text-muted">
              <span>{t.totals.subtotal}</span>
              <span className="font-medium text-ink">
                {formatAud(order.subtotal_cents)}
              </span>
            </div>
            {order.discount_total_cents > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>{t.totals.discount}</span>
                <span className="font-medium">
                  -{formatAud(order.discount_total_cents)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-muted">
              <span>
                {format(t.totals.shipping, {
                  method:
                    order.shipping_method === "pickup"
                      ? t.totals.pickup
                      : order.shipping_method === "express"
                        ? t.totals.express
                        : t.totals.standard,
                })}
              </span>
              <span className="font-medium text-ink">
                {order.shipping_total_cents === 0
                  ? t.totals.free
                  : formatAud(order.shipping_total_cents)}
              </span>
            </div>
            <div className="border-t border-line pt-3 flex justify-between font-semibold text-ink">
              <span>{t.totals.grandTotal}</span>
              <span className="text-base">{formattedTotal}</span>
            </div>
            {giftCardTotalCents > 0 && (
              <>
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>{t.totals.giftCard}</span>
                  <span>-{formatAud(giftCardTotalCents)}</span>
                </div>
                {!isFullyPaidByGiftCard && (
                  <div className="border-t border-line pt-2 flex justify-between font-semibold text-ink">
                    <span>{t.totals.totalToTransfer}</span>
                    <span className="text-base">{formattedTransfer}</span>
                  </div>
                )}
              </>
            )}
            {settings?.gst_registered && (
              <p className="text-right text-xs text-muted">
                {format(t.totals.gstIncluded, {
                  gst: formatAud(order.gst_total_cents),
                })}
              </p>
            )}
          </div>

          {order.shipping_method === "pickup" ? (
            <div className="rounded-lg border border-line bg-white p-5 text-sm space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-ink mb-2">
                {t.pickup.title}
              </h3>
              <p className="text-ink">
                {settings?.pickup_address
                  ? format(t.pickup.pickUpAt, { address: settings.pickup_address })
                  : t.pickup.addressUnavailable}
              </p>
              {order.customer_name && (
                <p className="font-medium text-ink pt-1">{order.customer_name}</p>
              )}
              {order.phone && (
                <p className="text-xs text-muted">
                  {t.shippingAddress.phone}: {order.phone}
                </p>
              )}
            </div>
          ) : (
            shippingAddress && (
              <div className="rounded-lg border border-line bg-white p-5 text-sm space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-ink mb-2">
                  {t.shippingAddress.title}
                </h3>
                <p className="font-medium text-ink">
                  {[shippingAddress.first_name, shippingAddress.last_name]
                    .filter(Boolean)
                    .join(" ")}
                </p>
                <p className="text-muted">{shippingAddress.line1}</p>
                {shippingAddress.line2 && (
                  <p className="text-muted">{shippingAddress.line2}</p>
                )}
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
                  <p className="text-muted">
                    {shippingAddress.country === "AU" ? "Australia" : shippingAddress.country}
                  </p>
                )}
                {shippingAddress.phone && (
                  <p className="text-xs text-muted pt-1">
                    {t.shippingAddress.phone}: {shippingAddress.phone}
                  </p>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
