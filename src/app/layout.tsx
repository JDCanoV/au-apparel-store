import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";
import { isDbConfigured, isStripeConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: { default: "AU Apparel", template: "%s | AU Apparel" },
  description: "Tienda online de indumentaria (Australia, AUD, GST incluido).",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const dbReady = isDbConfigured;
  const stripeReady = isStripeConfigured;

  return (
    <html lang="en-AU">
      <body className="flex min-h-screen flex-col">
        <header className="border-b border-neutral-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between p-4">
            <Link href="/" className="font-semibold tracking-tight">
              AU Apparel
            </Link>
            <div className="flex gap-5 text-sm text-neutral-600">
              <Link href="/shop" className="hover:text-neutral-900">
                Shop
              </Link>
              <Link href="/cart" className="hover:text-neutral-900">
                Cart
              </Link>
              <Link href="/admin" className="hover:text-neutral-900">
                Admin
              </Link>
            </div>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>

        <footer className="border-t border-neutral-200 bg-white">
          <div className="mx-auto max-w-5xl space-y-1 p-4 text-xs text-neutral-500">
            {!dbReady && (
              <p className="text-amber-600">
                DATABASE_URL sin configurar: copiá <code>.env.example</code> a{" "}
                <code>.env.local</code> para activar catálogo y checkout.
              </p>
            )}
            {!stripeReady && (
              <p className="text-amber-600">STRIPE_SECRET_KEY sin configurar: el checkout está inactivo.</p>
            )}
            {/* TODO(australia): renderizar desde store_settings (legal_name, abn) */}
            <p>
              Precios en AUD con GST incluido. ABN y razón social configurables en{" "}
              <code>store_settings</code>.
            </p>
            <p>Returns &amp; refunds según Australian Consumer Law.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
