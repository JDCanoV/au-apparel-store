import type { Metadata } from "next";

import { GIFT_CARD_AMOUNTS_CENTS } from "@/lib/gift-cards";
import { giftCardsMessages } from "@/lib/i18n/messages/gift-cards";
import { getLocale } from "@/lib/i18n/server";
import { formatAud } from "@/lib/money";
import { getStoreSettings } from "@/lib/store-settings";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { GiftCardBalanceForm } from "./balance-form";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = giftCardsMessages[locale];

  return {
    title: t.metadata.title,
    description: t.metadata.description,
  };
}

export default async function GiftCardsPage() {
  const locale = await getLocale();
  const t = giftCardsMessages[locale];
  const settings = await getStoreSettings();

  let whatsappUrl = "";
  if (settings?.whatsapp_number) {
    try {
      whatsappUrl = buildWhatsAppLink(
        settings.whatsapp_number,
        t.howItWorks.whatsappMessage,
      );
    } catch {
      whatsappUrl = "";
    }
  }

  const steps = [
    {
      num: "01",
      title: t.howItWorks.step1Title,
      description: t.howItWorks.step1Desc,
    },
    {
      num: "02",
      title: t.howItWorks.step2Title,
      description: t.howItWorks.step2Desc,
    },
    {
      num: "03",
      title: t.howItWorks.step3Title,
      description: t.howItWorks.step3Desc,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-16 pb-16">
      {/* Encabezado centrado en MAYÚSCULAS con tracking amplio y mucho aire */}
      <header className="space-y-3 py-6 text-center sm:py-10">
        <h1 className="font-display text-xs font-medium uppercase tracking-[0.25em] text-ink sm:text-sm">
          {t.title}
        </h1>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-muted sm:text-sm">
          {t.subtitle}
        </p>
      </header>

      {/* Bloque 1: Cómo funcionan */}
      <section aria-labelledby="how-it-works-heading" className="space-y-8">
        <div className="border-b border-line pb-3 text-center sm:text-left">
          <h2
            id="how-it-works-heading"
            className="font-display text-xs font-medium uppercase tracking-[0.2em] text-ink"
          >
            {t.howItWorks.title}
          </h2>
        </div>

        {/* 3 pasos */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          {steps.map((step) => (
            <div
              key={step.num}
              className="flex flex-col space-y-2.5 rounded-md border border-line bg-surface/50 p-5"
            >
              <span className="font-mono text-xs font-semibold tracking-wider text-brand">
                {step.num}
              </span>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
                {step.title}
              </h3>
              <p className="text-xs leading-relaxed text-muted">
                {step.description}
              </p>
            </div>
          ))}
        </div>

        {/* Montos disponibles leídos de GIFT_CARD_AMOUNTS_CENTS */}
        <div className="space-y-3 rounded-md border border-line bg-white p-6">
          <span className="block text-xs font-medium uppercase tracking-wider text-ink">
            {t.howItWorks.availableAmountsLabel}
          </span>
          <div className="flex flex-wrap gap-2.5">
            {GIFT_CARD_AMOUNTS_CENTS.map((amount) => (
              <span
                key={amount}
                className="inline-flex items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-xs font-medium text-ink"
              >
                {formatAud(amount)}
              </span>
            ))}
          </div>
        </div>

        {/* Botón WhatsApp (si la tienda tiene número configurado) */}
        {whatsappUrl && (
          <div className="flex justify-center pt-2 sm:justify-start">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-6 py-3 text-xs font-medium uppercase tracking-wider text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {t.howItWorks.whatsappButton}
            </a>
          </div>
        )}
      </section>

      {/* Bloque 2: Consulta tu saldo */}
      <section aria-labelledby="balance-heading" className="space-y-6">
        <div className="border-b border-line pb-3 text-center sm:text-left">
          <h2
            id="balance-heading"
            className="font-display text-xs font-medium uppercase tracking-[0.2em] text-ink"
          >
            {t.balance.title}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {t.balance.subtitle}
          </p>
        </div>

        <GiftCardBalanceForm t={t.balance} />
      </section>

      {/* Bloque 3: Términos */}
      <section aria-labelledby="terms-heading" className="space-y-6">
        <div className="border-b border-line pb-3 text-center sm:text-left">
          <h2
            id="terms-heading"
            className="font-display text-xs font-medium uppercase tracking-[0.2em] text-ink"
          >
            {t.terms.title}
          </h2>
        </div>

        <ul className="list-outside list-disc space-y-3 pl-4 text-xs leading-relaxed text-muted">
          {t.terms.items.map((term, index) => (
            <li key={index} className="pl-1">
              {term}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
