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
          <div className="bg-brand px-4 py-2 text-center text-xs tracking-wide text-white">
            {format(t.announcement, { count: FREE_SHIPPING_MIN_ITEMS })}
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
