import type { Metadata } from "next";
import { Cormorant_Garamond, Poppins, Rubik } from "next/font/google";

import "./globals.css";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { getCartItemCount } from "@/lib/cart";
import { commonMessages } from "@/lib/i18n/messages/common";
import { getLocale } from "@/lib/i18n/server";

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
        {/* Barra de anuncio arriba */}
        <div className="bg-brand px-4 py-2 text-center text-xs tracking-wide text-white">
          {t.announcement}
        </div>

        {/* Header blanco, sticky */}
        <SiteHeader locale={locale} t={t} cartCount={cartCount} />

        {/* Main con wrapper mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 */}
        <main className="flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-8">
            {children}
          </div>
        </main>

        {/* Footer */}
        <SiteFooter t={t} />

        {/* WhatsApp flotante */}
        <WhatsAppButton ariaLabel={t.whatsapp.buttonLabel} />
      </body>
    </html>
  );
}
