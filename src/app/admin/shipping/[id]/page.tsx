import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { ShippingZoneForm } from "@/components/admin/ShippingZoneForm";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import { format } from "@/lib/i18n/format";
import {
  adminShippingMessages,
} from "@/lib/i18n/messages/admin-shipping";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminShippingMessages[locale];
  return {
    title: t.meta.editTitle,
  };
}

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function AdminEditShippingZonePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminShippingMessages[locale];

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const db = getDb();
  const [zone] = await db
    .select()
    .from(shippingZones)
    .where(eq(shippingZones.id, parsedId.data))
    .limit(1);

  if (!zone) {
    notFound();
  }

  return (
    <div className="space-y-6">
      {/* Header & Breadcrumb */}
      <div className="border-b border-line pb-5">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link href="/admin" className="hover:underline hover:text-ink">
            {t.breadcrumbs.admin}
          </Link>
          <span>/</span>
          <Link
            href="/admin/shipping"
            className="hover:underline hover:text-ink"
          >
            {t.breadcrumbs.shipping}
          </Link>
          <span>/</span>
          <span>{t.breadcrumbs.edit}</span>
        </div>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {format(t.edit.title, { name: zone.name })}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t.edit.description}
            </p>
          </div>
          <Link
            href="/admin/shipping"
            className="inline-flex min-h-[44px] items-center rounded-md border border-brand bg-white px-3.5 py-2 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors"
          >
            ← {t.edit.backToList}
          </Link>
        </div>
      </div>

      {/* Formulario de edición */}
      <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
        <ShippingZoneForm zone={zone} t={t} />
      </div>
    </div>
  );
}
