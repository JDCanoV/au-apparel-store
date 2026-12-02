import Image from "next/image";
import Link from "next/link";

import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { CommonMessages } from "@/lib/i18n/messages/common";

interface SiteHeaderProps {
  locale: Locale;
  t: CommonMessages;
  cartCount: number;
}

export function SiteHeader({ locale, t, cartCount }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Left: Hamburger (mobile) + Logo */}
        <div className="flex items-center gap-3">
          {/* Hamburger menu for mobile with details/summary (no-JS) */}
          <details className="group md:hidden">
            <summary
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm text-ink hover:text-brand focus:outline-none focus:ring-2 focus:ring-brand list-none [&::-webkit-details-marker]:hidden"
              aria-label={t.nav.menu}
            >
              <svg
                className="h-5 w-5 group-open:hidden"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
              <svg
                className="hidden h-5 w-5 group-open:block"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </summary>

            <nav className="absolute left-0 top-full w-full border-b border-line bg-white px-6 py-5 shadow-md flex flex-col gap-3 text-center text-[13px] font-medium tracking-widest uppercase">
              <Link
                href="/shop"
                className="py-2 text-ink hover:text-brand transition-colors border-b border-line/50"
              >
                {t.nav.shop}
              </Link>
              <Link
                href="/shop"
                className="py-2 text-ink hover:text-brand transition-colors"
              >
                {t.nav.newIn}
              </Link>
            </nav>
          </details>

          <Link
            href="/"
            className="block hover:opacity-90 transition-opacity focus:outline-none focus:ring-2 focus:ring-brand rounded-sm"
          >
            <Image
              src="/brand/logo-horizontal.png"
              alt="María Antonia AU"
              width={1065}
              height={220}
              priority
              className="h-7 w-auto sm:h-9"
            />
          </Link>
        </div>

        {/* Center: Navigation in desktop */}
        <nav className="hidden md:flex items-center gap-8 text-[13px] uppercase tracking-widest font-medium text-ink">
          <Link href="/shop" className="hover:text-brand transition-colors">
            {t.nav.shop}
          </Link>
          <Link href="/shop" className="hover:text-brand transition-colors">
            {t.nav.newIn}
          </Link>
        </nav>

        {/* Right: LanguageSwitcher + Cart Icon */}
        <div className="flex items-center gap-3 sm:gap-4">
          <LanguageSwitcher currentLocale={locale} />

          <Link
            href="/cart"
            className="flex items-center gap-1.5 p-1 text-ink hover:text-brand focus:outline-none focus:ring-2 focus:ring-brand rounded-sm transition-colors"
            aria-label={format(t.cart.count, { count: cartCount })}
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25c-.67 0-1.19-.578-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119.993z"
              />
            </svg>
            <span className="text-xs font-semibold tabular-nums text-ink">
              ({cartCount})
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
