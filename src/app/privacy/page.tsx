import type { Metadata } from "next";

import { LegalPage } from "@/components/LegalPage";
import { privacyMessages } from "@/lib/i18n/messages/legal-privacy";
import { getLocale } from "@/lib/i18n/server";
import { getStoreSettings } from "@/lib/store-settings";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: privacyMessages[locale].metaTitle };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  const t = privacyMessages[locale];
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
      }}
    />
  );
}
