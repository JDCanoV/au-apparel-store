import Link from "next/link";

import { logout } from "@/actions/admin-auth";
import { requireAdmin } from "@/lib/auth/admin";
import { format } from "@/lib/i18n/format";
import { adminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { getLocale } from "@/lib/i18n/server";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminOrdersMessages[locale].dashboard;

  const greeting = format(t.greeting, { email: admin.email ?? "" });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">
            {t.sectionTitle}
          </p>
          <h1 className="mt-1 text-2xl font-display font-medium text-ink">
            {greeting}
          </h1>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-md border border-brand bg-white px-4 py-2 text-xs font-medium text-brand shadow-xs hover:bg-brand/5 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 min-h-[44px] cursor-pointer transition-colors"
          >
            {t.logout}
          </button>
        </form>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {/* Orders Card */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-white p-6 shadow-xs hover:border-brand/40 transition-colors">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-surface text-brand">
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
                  d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
                />
              </svg>
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">
              {t.cards.orders.title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t.cards.orders.description}
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/admin/orders"
              className="inline-flex items-center text-sm font-medium text-brand hover:underline min-h-[44px]"
            >
              {t.cards.orders.action}
            </Link>
          </div>
        </div>

        {/* Products Card */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-white p-6 shadow-xs hover:border-brand/40 transition-colors">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-surface text-brand">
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
                  d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 6h.008v.008H6V6z"
                />
              </svg>
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">
              {t.cards.products.title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t.cards.products.description}
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/admin/products"
              className="inline-flex items-center text-sm font-medium text-brand hover:underline min-h-[44px]"
            >
              {t.cards.products.action}
            </Link>
          </div>
        </div>

        {/* Shipping Card */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-white p-6 shadow-xs hover:border-brand/40 transition-colors">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-surface text-brand">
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
                  d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V4.875c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h1.5"
                />
              </svg>
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">
              {t.cards.shipping.title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t.cards.shipping.description}
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/admin/shipping"
              className="inline-flex items-center text-sm font-medium text-brand hover:underline min-h-[44px]"
            >
              {t.cards.shipping.action}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
