import Link from "next/link";
import { asc } from "drizzle-orm";

import { ShippingZoneForm } from "@/components/admin/ShippingZoneForm";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import { formatAud } from "@/lib/money";

export const metadata = {
  title: "Zonas de envío | Admin",
};

export const dynamic = "force-dynamic";

export default async function AdminShippingZonesPage() {
  await requireAdmin();

  const db = getDb();
  const zones = await db
    .select()
    .from(shippingZones)
    .orderBy(asc(shippingZones.position), asc(shippingZones.name));

  return (
    <div className="space-y-8">
      {/* Header & Breadcrumb */}
      <div className="border-b border-neutral-200 pb-4">
        <div className="flex items-center gap-2">
          <Link href="/admin" className="text-xs text-neutral-500 hover:text-neutral-700">
            Admin
          </Link>
          <span className="text-xs text-neutral-400">/</span>
          <span className="text-xs text-neutral-700">Envíos</span>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
              Zonas de envío
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              Configura tarifas de envío estándar, express y umbrales de envío gratis por región.
            </p>
          </div>
        </div>
      </div>

      {/* Tabla de zonas de envío */}
      <div className="space-y-4">
        <h2 className="text-lg font-medium text-neutral-900">Zonas configuradas</h2>
        <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-neutral-600">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium uppercase tracking-wider text-neutral-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Pos.
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Nombre
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Países
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Estándar
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Express
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Gratis desde
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Activa
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {zones.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-neutral-500">
                      No hay zonas de envío configuradas.
                    </td>
                  </tr>
                ) : (
                  zones.map((zone) => (
                    <tr key={zone.id} className="hover:bg-neutral-50/50">
                      <td className="px-4 py-3 font-mono text-xs text-neutral-500">
                        {zone.position}
                      </td>
                      <td className="px-4 py-3 font-medium text-neutral-900">
                        <div className="flex items-center gap-2">
                          <span>{zone.name}</span>
                          {zone.is_rest_of_world && (
                            <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 border border-sky-300">
                              Resto del mundo
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-neutral-600">
                        {zone.is_rest_of_world && zone.countries.length === 0 ? (
                          <span className="text-neutral-400 italic">Todos (resto)</span>
                        ) : zone.countries.length > 0 ? (
                          <span className="font-mono text-xs">
                            {zone.countries.join(", ")}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-neutral-900">
                        {formatAud(zone.standard_cents)}
                      </td>
                      <td className="px-4 py-3">
                        {zone.express_cents !== null && zone.express_cents !== undefined
                          ? formatAud(zone.express_cents)
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {zone.free_threshold_cents !== null &&
                        zone.free_threshold_cents !== undefined
                          ? formatAud(zone.free_threshold_cents)
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {zone.is_active ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
                            Activa
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700 border border-neutral-300">
                            Inactiva
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/shipping/${zone.id}`}
                          className="rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 shadow-xs hover:bg-neutral-50"
                        >
                          Editar
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Formulario Nueva Zona */}
      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900">Nueva zona</h2>
          <p className="mt-1 text-xs text-neutral-600">
            Crea una nueva zona de envío asignando países específicos o marcándola como Resto del mundo.
          </p>
        </div>
        <ShippingZoneForm />
      </div>
    </div>
  );
}
