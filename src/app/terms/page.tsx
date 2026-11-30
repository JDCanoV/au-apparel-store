import type { Metadata } from "next";

import { LegalPage } from "@/components/LegalPage";
import { termsMessages } from "@/lib/i18n/messages/legal-terms";
import { getLocale } from "@/lib/i18n/server";
import { FREE_SHIPPING_MIN_ITEMS } from "@/lib/money";
import { getStoreSettings } from "@/lib/store-settings";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: termsMessages[locale].metaTitle };
}

export default async function TermsPage() {
  const locale = await getLocale();
  const t = termsMessages[locale];
  const settings = await getStoreSettings();

  return (
    <LegalPage
      title={t.title}
      intro={t.intro}
      sections={t.sections}
      vars={{
        seller: settings?.legal_name ?? "",
        abnClause: settings?.abn ? ` (ABN ${settings.abn})` : "",
        email: settings?.support_email ?? "",
        gstClause: settings?.gst_registered ? t.gstRegistered : t.gstNotRegistered,
        days: settings?.standard_return_window_days ?? 14,
        min: FREE_SHIPPING_MIN_ITEMS,
      }}
    />
  );
}
