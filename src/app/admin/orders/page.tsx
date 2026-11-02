import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import { formatAud } from "@/lib/money";

export const metadata = {
  title: "Pedidos | Admin",
};

export const dynamic = "force-dynamic";

const statusParamSchema = z
  .enum(["pending", "paid", "cancelled", "all"])
  .catch("pending");

type StatusFilter = z.infer<typeof statusParamSchema>;

const FILTER_TABS: Array<{ label: string; value: StatusFilter }> = [
  { label: "Pendientes", value: "pending" },
  { label: "Pagados", value: "paid" },
  { label: "Cancelados", value: "cancelled" },
  { label: "Todos", value: "all" },
];

function formatSydneyDateTime(date: Date | null) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("es-AU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

function formatSydneyExpiry(date: Date | null, status: string) {
  if (status === "paid") return "Pagado";
  if (status === "cancelled") return "Cancelado";
  if (!date) return "—";

  const isPast = new Date(date).getTime() < Date.now();
  const formatted = new Intl.DateTimeFormat("es-AU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));

  return isPast ? `${formatted} (vencido)` : formatted;
}

function renderStatusBadge(status: string) {
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
          Pendiente
        </span>
      );
    case "paid":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
          Pagado
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 border border-red-300">
          Cancelado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-800 border border-neutral-300">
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

  const resolvedParams = await searchParams;
  const rawStatus = typeof resolvedParams.status === "string" ? resolvedParams.status : undefined;
  const currentFilter = statusParamSchema.parse(rawStatus);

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
      {/* Encabezado */}
      <div className="flex flex-col gap-4 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <Link href="/admin" className="hover:underline">
              Admin
            </Link>
            <span>/</span>
            <span>Pedidos</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">
            Gestión de Pedidos
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Listado de los pedidos más recientes (máx. 100). Horarios mostrados en hora de Sídney.
          </p>
        </div>
      </div>

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        {FILTER_TABS.map((tab) => {
          const isActive = currentFilter === tab.value;
          return (
            <Link
              key={tab.value}
              href={`/admin/orders?status=${tab.value}`}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-neutral-900 text-white"
                  : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Tabla de pedidos */}
      {orderRows.length === 0 ? (
        <div className="rounded-lg border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          No se encontraron pedidos con el estado seleccionado ({currentFilter}).
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
            <thead className="bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Pedido
                </th>
                <th scope="col" className="px-4 py-3">
                  Fecha (Sídney)
                </th>
                <th scope="col" className="px-4 py-3">
                  Cliente
                </th>
                <th scope="col" className="px-4 py-3">
                  Total AUD
                </th>
                <th scope="col" className="px-4 py-3">
                  Estado
                </th>
                <th scope="col" className="px-4 py-3">
                  Vence (Sídney)
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 bg-white">
              {orderRows.map((order) => {
                const orderRef = order.order_ref ?? order.id.slice(0, 8);
                const clientName = order.customer_name || order.email;
                const formattedDate = formatSydneyDateTime(order.placed_at ?? order.created_at);
                const formattedExpiry = formatSydneyExpiry(order.expires_at, order.payment_status);
                const formattedTotal = formatAud(order.grand_total_cents);

                return (
                  <tr key={order.id} className="hover:bg-neutral-50">
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-neutral-900">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="text-neutral-900 underline hover:text-neutral-600"
                      >
                        {orderRef}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-600">
                      {formattedDate}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-neutral-900">{clientName}</div>
                      {order.customer_name && (
                        <div className="text-xs text-neutral-500">{order.email}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-neutral-900">
                      {formattedTotal}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {renderStatusBadge(order.payment_status)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-neutral-600 font-mono">
                      {formattedExpiry}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-medium text-neutral-900 underline hover:text-neutral-600"
                      >
                        Ver detalle &rarr;
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
