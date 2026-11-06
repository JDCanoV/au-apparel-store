import type { Metadata } from "next";
import Link from "next/link";

import { orderMessages } from "@/lib/i18n/messages/order";
import { format, getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: orderMessages[locale].processing.metaTitle,
  };
}

/**
 * Página de retorno del checkout. NO confirma el pago: la confirmación
 * ocurre en el webhook. Aquí solo mostramos un estado transitorio.
 * TODO(fase 2): consultar el estado real de la orden por session_id
 * (polling corto) y redirigir a /orders/[ref] cuando esté paid.
 */
export default async function ProcessingPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id } = await searchParams;
  const locale = await getLocale();
  const t = orderMessages[locale].processing;

  return (
    <div className="mx-auto max-w-lg space-y-6 rounded-lg border border-line bg-white p-6 sm:p-8 text-center my-8 shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface">
        <svg
          className="h-6 w-6 animate-spin text-brand"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      </div>

      <div className="space-y-2">
        <h1 className="font-display text-lg uppercase tracking-wider text-ink sm:text-xl">
          {t.title}
        </h1>
        <p className="text-sm text-muted leading-relaxed">
          {t.description}
        </p>
      </div>

      {session_id && (
        <p className="break-all font-mono text-xs text-muted/70 bg-surface rounded p-2">
          {format(t.session, { sessionId: session_id })}
        </p>
      )}

      <div className="pt-2">
        <Link
          href="/shop"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand px-6 py-2.5 text-sm font-medium text-brand transition hover:bg-brand hover:text-white"
        >
          {t.backToShop}
        </Link>
      </div>
    </div>
  );
}
