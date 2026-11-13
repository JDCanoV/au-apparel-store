"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Flecha "volver": regresa a la pagina anterior de la tienda (conserva filtro
 * y scroll). Sin JS, o si el cliente llego directo desde afuera, va a /shop.
 */
export function BackLink({ label }: { label: string }) {
  const router = useRouter();

  return (
    <Link
      href="/shop"
      onClick={(event) => {
        // navigation.entries() solo contiene paginas de este sitio: index > 0
        // significa que hay una pagina nuestra a la cual volver.
        const nav = (
          window as { navigation?: { currentEntry?: { index: number } | null } }
        ).navigation;
        if ((nav?.currentEntry?.index ?? 0) > 0) {
          event.preventDefault();
          router.back();
        }
      }}
      className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm px-2 text-xs font-medium uppercase tracking-wider text-ink transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <svg
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
      <span>{label}</span>
    </Link>
  );
}
