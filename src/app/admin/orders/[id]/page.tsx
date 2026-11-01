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
import { formatAud } from "@/lib/money";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const metadata = {
  title: "Detalle del Pedido | Admin",
};

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

function formatSydneyDateTime(date: Date | null | string) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("es-AU", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

function renderStatusBadge(status: string) {
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-300">
          Pendiente de pago
        </span>
      );
    case "paid":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-300">
          Pagado
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-800 border border-red-300">
          Cancelado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-800 border border-neutral-300">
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

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const db = getDb();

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

  let whatsAppUrl: string | null = null;
  if (order.phone) {
    try {
      const defaultText = `Hola${order.customer_name ? ` ${order.customer_name}` : ""}, te contactamos desde AU Apparel sobre tu pedido ${orderRef}.`;
      whatsAppUrl = buildWhatsAppLink(order.phone, defaultText);
    } catch {
      whatsAppUrl = null;
    }
  }

  return (
    <div className="space-y-8">
      {/* Encabezado y navegación */}
      <div className="flex flex-col gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <Link href="/admin" className="hover:underline">
              Admin
            </Link>
            <span>/</span>
            <Link href="/admin/orders" className="hover:underline">
              Pedidos
            </Link>
            <span>/</span>
            <span className="font-mono">{orderRef}</span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
              Pedido {orderRef}
            </h1>
            {renderStatusBadge(order.payment_status)}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Realizado el {formatSydneyDateTime(order.placed_at ?? order.created_at)} (Hora de Sídney)
          </p>
        </div>

        <Link
          href="/admin/orders"
          className="self-start rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 shadow-xs hover:bg-neutral-50 sm:self-auto"
        >
          &larr; Volver a pedidos
        </Link>
      </div>

      {/* Formularios de Acción si está pendiente */}
      {order.payment_status === "pending" && (
        <section aria-label="Acciones de pedido">
          <OrderActions orderId={order.id} />
        </section>
      )}

      {/* Grid de Información Principal: Contacto, Dirección, Pago */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Contacto */}
        <div className="rounded-lg border border-neutral-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
            Contacto del Cliente
          </h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div>
              <dt className="text-xs text-neutral-500">Nombre</dt>
              <dd className="font-medium text-neutral-900">
                {order.customer_name ?? "No especificado"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Email</dt>
              <dd>
                <a
                  href={`mailto:${order.email}`}
                  className="text-neutral-900 underline hover:text-neutral-600"
                >
                  {order.email}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">WhatsApp / Teléfono</dt>
              <dd className="mt-1">
                {order.phone ? (
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                    <span className="font-mono text-neutral-900">{order.phone}</span>
                    {whatsAppUrl && (
                      <a
                        href={whatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-300 hover:bg-emerald-100"
                      >
                        Abrir WhatsApp &rarr;
                      </a>
                    )}
                  </div>
                ) : (
                  <span className="text-neutral-400">No especificado</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* Dirección de Envío */}
        <div className="rounded-lg border border-neutral-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
            Dirección de Envío
          </h2>
          {shippingAddress ? (
            <div className="mt-3 text-sm text-neutral-800 space-y-1">
              <p className="font-medium text-neutral-900">
                {shippingAddress.first_name} {shippingAddress.last_name}
              </p>
              <p>{shippingAddress.line1}</p>
              {shippingAddress.line2 && <p>{shippingAddress.line2}</p>}
              <p>
                {[shippingAddress.suburb || shippingAddress.city, shippingAddress.state, shippingAddress.postcode]
                  .filter(Boolean)
                  .join(" ")}
              </p>
              <p className="text-xs font-semibold uppercase text-neutral-500">
                {shippingAddress.country === "AU" ? "Australia" : shippingAddress.country}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-neutral-400">No hay dirección de envío registrada.</p>
          )}
        </div>

        {/* Estado y Detalles del Pago */}
        <div className="rounded-lg border border-neutral-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
            Estado del Pago
          </h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div>
              <dt className="text-xs text-neutral-500">Método</dt>
              <dd className="font-medium text-neutral-900">
                {order.payment_method === "bank_transfer"
                  ? "Transferencia bancaria (AUD)"
                  : order.payment_method}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Vencimiento del pedido</dt>
              <dd className="font-mono text-xs text-neutral-800">
                {formatSydneyDateTime(order.expires_at)}
              </dd>
            </div>
            {order.payment_status === "paid" && (
              <div className="rounded bg-emerald-50 p-2 text-xs text-emerald-900 border border-emerald-200">
                <p className="font-semibold">Pago confirmado</p>
                {orderPayments[0]?.confirmed_by && (
                  <p className="mt-0.5">Admin ID: {orderPayments[0].confirmed_by}</p>
                )}
                {orderPayments[0]?.confirmed_at && (
                  <p className="mt-0.5">Fecha: {formatSydneyDateTime(orderPayments[0].confirmed_at)}</p>
                )}
                {orderPayments[0]?.transfer_reference && (
                  <p className="mt-0.5 font-mono">Ref: {orderPayments[0].transfer_reference}</p>
                )}
              </div>
            )}
            {order.payment_status === "cancelled" && (
              <div className="rounded bg-red-50 p-2 text-xs text-red-900 border border-red-200">
                <p className="font-semibold">Pedido cancelado</p>
                {order.cancelled_at && (
                  <p className="mt-0.5">Fecha: {formatSydneyDateTime(order.cancelled_at)}</p>
                )}
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Ítems del Pedido */}
      <div className="rounded-lg border border-neutral-200 bg-white shadow-xs">
        <div className="border-b border-neutral-200 px-6 py-4">
          <h2 className="text-base font-semibold text-neutral-900">Ítems del Pedido</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
            <thead className="bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-600">
              <tr>
                <th scope="col" className="px-6 py-3">
                  Producto
                </th>
                <th scope="col" className="px-6 py-3">
                  SKU
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Precio unitario
                </th>
                <th scope="col" className="px-6 py-3 text-center">
                  Cantidad
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 bg-white">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-6 py-4">
                    <div className="font-medium text-neutral-900">{item.product_title}</div>
                    <div className="text-xs text-neutral-500">{item.variant_title}</div>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-neutral-600">
                    {item.sku}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-right font-medium text-neutral-900">
                    {formatAud(item.unit_price_cents)}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-center font-medium text-neutral-900">
                    {item.quantity}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-right font-semibold text-neutral-900">
                    {formatAud(item.line_total_cents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Resumen de Totales con GST */}
        <div className="border-t border-neutral-200 bg-neutral-50 p-6">
          <div className="ml-auto max-w-xs space-y-2 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span className="font-medium text-neutral-900">
                {formatAud(order.subtotal_cents)}
              </span>
            </div>
            {order.discount_total_cents > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Descuento</span>
                <span className="font-medium">
                  -{formatAud(order.discount_total_cents)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600">
              <span>Envío ({order.shipping_method ?? "Estándar"})</span>
              <span className="font-medium text-neutral-900">
                {formatAud(order.shipping_total_cents)}
              </span>
            </div>
            <div className="border-t border-neutral-300 pt-2 flex justify-between text-base font-bold text-neutral-900">
              <span>Total (AUD)</span>
              <span>{formatAud(order.grand_total_cents)}</span>
            </div>
            <div className="flex justify-between text-xs text-neutral-500">
              <span>GST incluido (10%)</span>
              <span>{formatAud(order.gst_total_cents)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Timeline de Order Events */}
      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-neutral-900">Historial de Eventos</h2>
        <p className="mt-1 text-xs text-neutral-500">
          Registro cronológico de cambios de estado y acciones administrativas sobre este pedido.
        </p>

        {events.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-400">Sin eventos registrados aún.</p>
        ) : (
          <div className="mt-6 flow-root">
            <ul className="-mb-8">
              {events.map((ev, idx) => {
                const isLast = idx === events.length - 1;
                return (
                  <li key={ev.id}>
                    <div className="relative pb-8">
                      {!isLast && (
                        <span
                          className="absolute left-4 top-4 -ml-px h-full w-0.5 bg-neutral-200"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 ring-8 ring-white text-xs font-mono font-bold text-neutral-700">
                            &bull;
                          </span>
                        </div>
                        <div className="flex min-w-0 flex-1 justify-between space-x-4 pt-1.5">
                          <div>
                            <p className="text-sm font-semibold text-neutral-900">
                              {ev.event_type}
                            </p>
                            {ev.message && (
                              <p className="mt-0.5 text-sm text-neutral-600">
                                {ev.message}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-neutral-400">
                              Por: <span className="font-mono">{ev.created_by}</span>
                            </p>
                          </div>
                          <div className="whitespace-nowrap text-right text-xs text-neutral-500">
                            <time dateTime={new Date(ev.created_at).toISOString()}>
                              {formatSydneyDateTime(ev.created_at)}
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
  );
}
