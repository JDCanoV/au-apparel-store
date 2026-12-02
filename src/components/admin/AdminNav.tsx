"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "@/actions/admin-auth";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ScrollActiveIntoView } from "@/components/ScrollActiveIntoView";
import { isAdminRouteActive } from "@/lib/admin-nav";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { AdminNavMessages } from "@/lib/i18n/messages/admin-nav";

interface AdminNavProps {
  locale: Locale;
  t: AdminNavMessages;
  isAdmin: boolean;
  pendingOrdersCount?: number;
}

export function AdminNav({
  locale,
  t,
  isAdmin,
  pendingOrdersCount = 0,
}: AdminNavProps) {
  const pathname = usePathname() || "";
  const isLoginPage = pathname === "/admin/login";
  const showControls = isAdmin && !isLoginPage;

  const navItems = [
    { href: "/admin", label: t.nav.home },
    {
      href: "/admin/orders",
      label: t.nav.orders,
      badge: pendingOrdersCount,
    },
    { href: "/admin/products", label: t.nav.products },
    { href: "/admin/categories", label: t.nav.categories },
    { href: "/admin/gift-cards", label: t.nav.giftCards },
    { href: "/admin/shipping", label: t.nav.shipping },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-white">
      {/* Barra principal superior */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Marca: monograma MA · Admin (link a /admin) */}
        <div className="flex items-center gap-6">
          <Link
            href="/admin"
            className="flex items-center gap-1.5 rounded-sm py-1 text-ink transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Image
              src="/brand/monogram.png"
              alt="María Antonia AU"
              width={401}
              height={257}
              className="h-7 w-auto"
            />
            <span className="text-sm text-muted">·</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Admin
            </span>
          </Link>
        </div>

        {/* Links desktop (>=768px) */}
        {showControls && (
          <nav
            aria-label={t.aria.adminNav}
            className="hidden md:flex items-center gap-1 lg:gap-2"
          >
            {navItems.map((item) => {
              const isActive = isAdminRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-medium uppercase tracking-wider transition-colors rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    isActive
                      ? "border-b-2 border-brand font-semibold text-brand"
                      : "border-b-2 border-transparent text-muted hover:border-line hover:text-ink"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-bold leading-none text-white"
                      aria-label={format(t.aria.pendingOrdersCount, {
                        count: item.badge,
                      })}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Acciones a la derecha */}
        <div className="flex items-center gap-2 sm:gap-3">
          {showControls && (
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex min-h-[44px] items-center gap-1 rounded-sm px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span>{t.nav.viewStore}</span>
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                />
              </svg>
            </Link>
          )}

          <LanguageSwitcher currentLocale={locale} />

          {showControls && (
            <form action={logout} className="inline-flex items-center">
              <button
                type="submit"
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-brand bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-xs transition-colors hover:bg-brand/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {t.nav.logout}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Fila móvil (<768px): scroll horizontal propio sin barra visible */}
      {showControls && (
        <nav
          aria-label={t.aria.adminNav}
          className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-line px-4 py-2 snap-x snap-proximity scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <ScrollActiveIntoView activeKey={pathname} />
          {navItems.map((item) => {
            const isActive = isAdminRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex min-h-[44px] shrink-0 snap-start items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  isActive
                    ? "bg-brand text-white"
                    : "border border-line bg-surface text-ink hover:border-brand/40"
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      isActive ? "bg-white text-brand" : "bg-brand text-white"
                    }`}
                    aria-label={format(t.aria.pendingOrdersCount, {
                      count: item.badge,
                    })}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {/* En móvil: link "Ver tienda" al final de la fila deslizable */}
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] shrink-0 snap-start items-center gap-1 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-colors hover:border-brand/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span>{t.nav.viewStore}</span>
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
              />
            </svg>
          </Link>
        </nav>
      )}
    </header>
  );
}
