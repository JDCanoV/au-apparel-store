import type { Metadata } from "next";

import { LegalPage } from "@/components/LegalPage";
import { legalMessages } from "@/lib/i18n/messages/legal";
import { getLocale } from "@/lib/i18n/server";
import { getStoreSettings } from "@/lib/store-settings";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: legalMessages[locale].returns.metaTitle };
}

export default async function ReturnsPage() {
  const locale = await getLocale();
  const t = legalMessages[locale].returns;
  const settings = await getStoreSettings();

  return (
    <LegalPage
      title={t.title}
      intro={t.intro}
      sections={t.sections}
      vars={{
        days: settings?.standard_return_window_days ?? 14,
        email: settings?.support_email ?? "",
      }}
    />
  );
}
