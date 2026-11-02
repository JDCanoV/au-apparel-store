import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { ShippingZoneForm } from "@/components/admin/ShippingZoneForm";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";

export const metadata = {
  title: "Editar zona de envío | Admin",
};

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function AdminEditShippingZonePage({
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
      <div className="border-b border-neutral-200 pb-4">
        <div className="flex items-center gap-2">
          <Link href="/admin" className="text-xs text-neutral-500 hover:text-neutral-700">
            Admin
          </Link>
          <span className="text-xs text-neutral-400">/</span>
          <Link
            href="/admin/shipping"
            className="text-xs text-neutral-500 hover:text-neutral-700"
          >
            Envíos
          </Link>
          <span className="text-xs text-neutral-400">/</span>
          <span className="text-xs text-neutral-700">Editar</span>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
              Editar zona: {zone.name}
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              Modifica las tarifas, los países incluidos o desactiva la zona según tus necesidades.
            </p>
          </div>
          <Link
            href="/admin/shipping"
            className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 shadow-xs hover:bg-neutral-50"
          >
            Volver a la lista
          </Link>
        </div>
      </div>

      {/* Formulario de edición */}
      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-xs">
        <ShippingZoneForm zone={zone} />
      </div>
    </div>
  );
}
