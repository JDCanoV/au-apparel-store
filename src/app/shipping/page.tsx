import type { Metadata } from "next";
import { eq } from "drizzle-orm";

import { LegalPage } from "@/components/LegalPage";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { legalMessages } from "@/lib/i18n/messages/legal";
import { getLocale } from "@/lib/i18n/server";
import { FREE_SHIPPING_MIN_ITEMS, formatAud } from "@/lib/money";
import { resolveShippingZone } from "@/lib/shipping";
import { getStoreSettings } from "@/lib/store-settings";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: legalMessages[locale].shipping.metaTitle };
}

export default async function ShippingPage() {
  const locale = await getLocale();
  const { shipping: t, common } = legalMessages[locale];
  const settings = await getStoreSettings();
  const zones = isDbConfigured
    ? await getDb().select().from(shippingZones).where(eq(shippingZones.is_active, true))
    : [];
  const auZone = resolveShippingZone(zones, "AU");

  return (
    <LegalPage
      title={t.title}
      intro={t.intro}
      sections={t.sections}
      vars={{
        price: auZone ? formatAud(auZone.standard_cents) : "—",
        min: FREE_SHIPPING_MIN_ITEMS,
        pickup: settings?.pickup_address?.trim() || common.noPickup,
        email: settings?.support_email ?? "",
      }}
    />
  );
}
