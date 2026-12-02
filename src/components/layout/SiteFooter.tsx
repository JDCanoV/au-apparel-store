import Image from "next/image";
import Link from "next/link";

import { isDbConfigured } from "@/lib/env";
import { format } from "@/lib/i18n/format";
import type { CommonMessages } from "@/lib/i18n/messages/common";
import { getStoreSettings } from "@/lib/store-settings";
import { buildWhatsAppLink } from "@/lib/whatsapp";

const INSTAGRAM_URL = "https://www.instagram.com/maria.antonia.au/";

interface SiteFooterProps {
  t: CommonMessages;
}

export async function SiteFooter({ t }: SiteFooterProps) {
  const currentYear = new Date().getFullYear();
  const settings = await getStoreSettings();

  let whatsappUrl = "";
  if (settings?.whatsapp_number) {
    try {
      whatsappUrl = buildWhatsAppLink(settings.whatsapp_number);
    } catch {
      whatsappUrl = "";
    }
  }

  return (
    <footer className="border-t border-line bg-surface text-ink">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        {/* 4 columns on desktop / stacked on mobile */}
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Col 1: Marca */}
          <div>
            <Image
              src="/brand/logo.png"
              alt="María Antonia AU"
              width={737}
              height={465}
              className="h-20 w-auto"
            />
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {t.footer.tagline}
            </p>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-xs text-muted hover:text-ink transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="0.75" fill="currentColor" stroke="none" />
              </svg>
              {t.footer.instagram}
            </a>
          </div>

          {/* Col 2: Shop */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.footer.shopTitle}
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link
                  href="/shop"
                  className="text-muted hover:text-ink transition-colors"
                >
                  {t.footer.allProducts}
                </Link>
              </li>
              <li>
                <Link
                  href="/shop"
                  className="text-muted hover:text-ink transition-colors"
                >
                  {t.footer.newIn}
                </Link>
              </li>
              <li>
                <Link
                  href="/gift-cards"
                  className="text-muted hover:text-ink transition-colors"
                >
                  {t.footer.giftCards}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Help */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.footer.helpTitle}
            </h2>
            <div className="mt-3 space-y-2 text-xs">
              {whatsappUrl ? (
                <p>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted hover:text-ink transition-colors underline underline-offset-2"
                  >
                    {t.footer.whatsappContact}
                  </a>
                </p>
              ) : (
                <p className="text-muted">{t.footer.whatsappContact}</p>
              )}
              <p>
                <Link href="/returns" className="text-muted hover:text-ink transition-colors">
                  {t.footer.returnsLink}
                </Link>
              </p>
              <p>
                <Link href="/shipping" className="text-muted hover:text-ink transition-colors">
                  {t.footer.shippingLink}
                </Link>
              </p>
              <p>
                <Link href="/terms" className="text-muted hover:text-ink transition-colors">
                  {t.footer.termsLink}
                </Link>
              </p>
              <p>
                <Link href="/privacy" className="text-muted hover:text-ink transition-colors">
                  {t.footer.privacyLink}
                </Link>
              </p>
            </div>
          </div>

          {/* Col 4: Payments */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              {t.footer.paymentsTitle}
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {t.footer.paymentsDesc}
            </p>
          </div>
        </div>

        {/* Database notice if not configured */}
        {!isDbConfigured && (
          <div className="mt-8 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
            {t.footer.dbWarning}
          </div>
        )}

        {/* Bottom bar with copyright and admin link */}
        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-line pt-6 sm:flex-row text-xs text-muted">
          <span>
            {format(t.footer.copyright, { year: currentYear })}
            {settings?.legal_name && ` · ${settings.legal_name}`}
            {settings?.abn && ` · ${format(t.footer.abn, { abn: settings.abn })}`}
          </span>
          <Link
            href="/admin"
            className="text-[11px] text-muted hover:text-ink transition-colors"
          >
            {t.footer.admin}
          </Link>
        </div>
      </div>
    </footer>
  );
}
