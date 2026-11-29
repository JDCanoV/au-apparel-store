import type { Metadata } from "next";
import { Cormorant_Garamond, Poppins, Rubik } from "next/font/google";

import "./globals.css";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import {
  StoreChrome,
  StoreContentWrapper,
} from "@/components/layout/StoreChrome";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { getCartItemCount } from "@/lib/cart";
import { format } from "@/lib/i18n/format";
import { commonMessages } from "@/lib/i18n/messages/common";
import { getLocale } from "@/lib/i18n/server";
import { FREE_SHIPPING_MIN_ITEMS } from "@/lib/money";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-poppins",
  display: "swap",
});

const rubik = Rubik({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-rubik",
  display: "swap",
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "AU Apparel", template: "%s | AU Apparel" },
  description: "Tienda online de indumentaria (Australia, AUD, GST incluido).",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const t = commonMessages[locale];
  const cartCount = await getCartItemCount();
  const htmlLang = locale === "en" ? "en-AU" : "es";

  return (
    <html
      lang={htmlLang}
      className={`${poppins.variable} ${rubik.variable} ${cormorantGaramond.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-white text-ink font-sans text-[14px] antialiased">
        {/* Barra de anuncio arriba y Header blanco (solo tienda) */}
        <StoreChrome>
          <div className="flex items-center justify-center gap-2 bg-accent px-4 py-2.5 text-center text-sm tracking-wide text-white sm:text-base">
            <svg
              className="h-[18px] w-[18px] shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.75}
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
              <path d="M15 18H9" />
              <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
              <circle cx="17" cy="18" r="2" />
              <circle cx="7" cy="18" r="2" />
            </svg>
            <span>
              <strong className="font-semibold tracking-wider">
                {t.announcementStrong}
              </strong>{" "}
              {format(t.announcementRest, { count: FREE_SHIPPING_MIN_ITEMS })}
            </span>
          </div>
          <SiteHeader locale={locale} t={t} cartCount={cartCount} />
        </StoreChrome>

        {/* Main */}
        <main className="flex-1">
          <StoreContentWrapper>{children}</StoreContentWrapper>
        </main>

        {/* Footer y WhatsApp flotante (solo tienda) */}
        <StoreChrome>
          <SiteFooter t={t} />
          <WhatsAppButton ariaLabel={t.whatsapp.buttonLabel} />
        </StoreChrome>
      </body>
    </html>
  );
}
