import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";

import { ShippingZoneForm } from "@/components/admin/ShippingZoneForm";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import {
  adminShippingMessages,
} from "@/lib/i18n/messages/admin-shipping";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminShippingMessages[locale];
  return {
    title: t.meta.listTitle,
  };
}

export const dynamic = "force-dynamic";

export default async function AdminShippingZonesPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminShippingMessages[locale];

  const db = getDb();
  const zones = await db
    .select()
    .from(shippingZones)
    .orderBy(asc(shippingZones.position), asc(shippingZones.name));

  return (
    <div className="space-y-8">
      {/* Header & Breadcrumb */}
      <div className="border-b border-line pb-5">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link href="/admin" className="hover:underline hover:text-ink">
            {t.breadcrumbs.admin}
          </Link>
          <span>/</span>
          <span>{t.breadcrumbs.shipping}</span>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {t.list.title}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t.list.description}
            </p>
          </div>
        </div>
      </div>

      {/* Tabla de zonas de envío */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.list.configuredZones}
          </h2>
        </div>
        <div className="overflow-hidden rounded-lg border border-line bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-ink">
              <thead className="border-b border-line bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.position}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.name}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.countries}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.standard}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.express}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.freeFrom}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t.list.table.active}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {t.list.table.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {zones.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-muted">
                      {t.list.table.empty}
                    </td>
                  </tr>
                ) : (
                  zones.map((zone) => (
                    <tr key={zone.id} className="hover:bg-surface/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-muted">
                        {zone.position}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">
                        <div className="flex items-center gap-2">
                          <span>{zone.name}</span>
                          {zone.is_rest_of_world && (
                            <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 border border-sky-300">
                              {t.list.table.restOfWorldBadge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {zone.is_rest_of_world && zone.countries.length === 0 ? (
                          <span className="text-muted/70 italic">{t.list.table.allRest}</span>
                        ) : zone.countries.length > 0 ? (
                          <span className="font-mono text-xs">
                            {zone.countries.join(", ")}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">
                        {formatAud(zone.standard_cents)}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {zone.express_cents !== null && zone.express_cents !== undefined
                          ? formatAud(zone.express_cents)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {zone.free_threshold_cents !== null &&
                        zone.free_threshold_cents !== undefined
                          ? formatAud(zone.free_threshold_cents)
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {zone.is_active ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-300">
                            {t.list.table.activeBadge}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted border border-line">
                            {t.list.table.inactiveBadge}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/shipping/${zone.id}`}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-md border border-brand bg-white px-3 py-1 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors"
                        >
                          {t.list.table.editButton}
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
      <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
        <div className="mb-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            {t.list.newZoneTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {t.list.newZoneDescription}
          </p>
        </div>
        <ShippingZoneForm t={t} />
      </div>
    </div>
  );
}
