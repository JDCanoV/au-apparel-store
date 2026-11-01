import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { orderAddresses, orderItems, orders, storeSettings } from "@/lib/db/schema";
import { formatAud } from "@/lib/money";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function statusLabel(status: string) {
  switch (status) {
    case "pending":
      return { text: "Pendiente de pago", color: "bg-amber-100 text-amber-800 border-amber-300" };
    case "paid":
      return { text: "Pagado", color: "bg-emerald-100 text-emerald-800 border-emerald-300" };
    case "cancelled":
      return { text: "Cancelado / Vencido", color: "bg-red-100 text-red-800 border-red-300" };
    case "refunded":
      return { text: "Reembolsado", color: "bg-blue-100 text-blue-800 border-blue-300" };
    default:
      return { text: status, color: "bg-neutral-100 text-neutral-800 border-neutral-300" };
  }
}

function formatDeadline(date: Date | null) {
  if (!date) return "24 horas desde la realización del pedido (hora de Sidney)";
  const formatted = new Intl.DateTimeFormat("es-AU", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(date);
  return `${formatted} (hora de Sidney)`;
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

  const statusInfo = statusLabel(order.payment_status);
  const whatsappNumber = settings?.whatsapp_number;
  const orderRef = order.order_ref ?? "Sin referencia";
  const formattedTotal = formatAud(order.grand_total_cents);

  const whatsappMessage = `Hola, adjunto el comprobante de transferencia para el pedido ${orderRef} por un total de ${formattedTotal}.`;
  const whatsappUrl = whatsappNumber ? buildWhatsAppLink(whatsappNumber, whatsappMessage) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-4">
      {/* Encabezado */}
      <div className="flex flex-col gap-2 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
              Pedido {orderRef}
            </h1>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusInfo.color}`}
            >
              {statusInfo.text}
            </span>
          </div>
          <p className="mt-1 text-sm text-neutral-500">
            Gracias por tu compra{order.customer_name ? `, ${order.customer_name}` : ""}.
          </p>
        </div>
        <Link
          href="/shop"
          className="self-start text-sm font-medium text-neutral-600 underline hover:text-neutral-900 sm:self-auto"
        >
          Volver a la tienda
        </Link>
      </div>

      {/* Datos bancarios para transferencia */}
      <div className="rounded-lg border-2 border-neutral-900 bg-neutral-50 p-6 shadow-sm">
        <h2 className="text-lg font-bold text-neutral-900">
          Datos para la transferencia bancaria (AUD)
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          Por favor realizá la transferencia antes de la fecha límite para confirmar tu pedido. El
          stock quedará reservado hasta entonces.
        </p>

        <div className="mt-4 rounded-md border border-neutral-200 bg-white p-4">
          <div className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-900 border border-amber-200">
            <span className="font-semibold">Referencia obligatoria: </span>
            <span className="font-mono text-base font-bold text-neutral-900">{orderRef}</span>
            <p className="text-xs text-amber-800 mt-1">
              Es indispensable incluir esta referencia en la transferencia para asociar tu pago.
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-neutral-500 uppercase tracking-wide">
                Titular de la cuenta
              </dt>
              <dd className="font-medium text-neutral-900">
                {settings?.bank_account_name ?? "AU Apparel Pty Ltd"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500 uppercase tracking-wide">BSB</dt>
              <dd className="font-mono font-medium text-neutral-900">
                {settings?.bank_bsb ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500 uppercase tracking-wide">Número de cuenta</dt>
              <dd className="font-mono font-medium text-neutral-900">
                {settings?.bank_account_number ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500 uppercase tracking-wide">PayID</dt>
              <dd className="font-mono font-medium text-neutral-900">
                {settings?.bank_payid ?? "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-neutral-500 uppercase tracking-wide">Monto exacto</dt>
              <dd className="text-lg font-bold text-neutral-900">{formattedTotal} AUD</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-neutral-500 uppercase tracking-wide">
                Fecha límite de pago
              </dt>
              <dd className="font-medium text-red-700">
                {formatDeadline(order.expires_at)}
              </dd>
            </div>
            {settings?.bank_transfer_instructions && (
              <div className="sm:col-span-2 border-t border-neutral-100 pt-2">
                <dt className="text-xs text-neutral-500 uppercase tracking-wide">Instrucciones</dt>
                <dd className="text-xs text-neutral-700 whitespace-pre-line mt-0.5">
                  {settings.bank_transfer_instructions}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Botón WhatsApp */}
        {whatsappUrl && (
          <div className="mt-5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <span>Enviar comprobante por WhatsApp</span>
            </a>
            <p className="mt-1.5 text-center text-xs text-neutral-500">
              Al hacer clic se abrirá WhatsApp con el mensaje preconfigurado incluyendo tu referencia de pedido.
            </p>
          </div>
        )}
      </div>

      {/* Resumen del pedido y líneas */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          <h2 className="text-lg font-semibold text-neutral-900">Artículos pedidos</h2>
          <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-4 p-4 text-sm">
                <div>
                  <p className="font-medium text-neutral-900">{item.product_title}</p>
                  <p className="text-xs text-neutral-500">
                    {item.variant_title} · SKU: {item.sku} · {item.quantity}{" "}
                    {item.quantity === 1 ? "unidad" : "unidades"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium text-neutral-900">
                    {formatAud(item.line_total_cents)}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {formatAud(item.unit_price_cents)} c/u
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-neutral-900">Totales</h2>
          <div className="space-y-2 rounded border border-neutral-200 bg-white p-4 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span>{formatAud(order.subtotal_cents)}</span>
            </div>
            {order.discount_total_cents > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Descuento</span>
                <span>-{formatAud(order.discount_total_cents)}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600">
              <span>
                Envío ({order.shipping_method === "express" ? "Express" : "Standard"})
              </span>
              <span>
                {order.shipping_total_cents === 0
                  ? "Gratis"
                  : formatAud(order.shipping_total_cents)}
              </span>
            </div>
            <div className="border-t border-neutral-200 pt-2 flex justify-between font-bold text-neutral-900">
              <span>Total (AUD)</span>
              <span>{formattedTotal}</span>
            </div>
            <p className="text-xs text-neutral-500 text-right">
              Incluye {formatAud(order.gst_total_cents)} de GST (10%)
            </p>
          </div>

          {shippingAddress && (
            <div className="rounded border border-neutral-200 bg-white p-4 text-sm">
              <h3 className="font-semibold text-neutral-900 mb-1">Dirección de entrega</h3>
              <p className="text-neutral-700">
                {shippingAddress.first_name} {shippingAddress.last_name}
              </p>
              <p className="text-neutral-700">{shippingAddress.line1}</p>
              {shippingAddress.line2 && (
                <p className="text-neutral-700">{shippingAddress.line2}</p>
              )}
              <p className="text-neutral-700">
                {[
                  shippingAddress.suburb,
                  shippingAddress.city,
                  shippingAddress.state,
                  shippingAddress.postcode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <p className="text-neutral-700">{shippingAddress.country}</p>
              {shippingAddress.phone && (
                <p className="text-xs text-neutral-500 mt-1">Tel: {shippingAddress.phone}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
