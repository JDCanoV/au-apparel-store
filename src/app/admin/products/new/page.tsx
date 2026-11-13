import type { Metadata } from "next";
import Link from "next/link";

import { NewProductForm } from "@/components/admin/NewProductForm";
import { listCategories } from "@/lib/admin-categories";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { adminProductNewMessages } from "@/lib/i18n/messages/admin-product-new";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminProductNewMessages[locale];
  return {
    title: t.meta.title,
  };
}

export const dynamic = "force-dynamic";

export default async function AdminNewProductPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminProductNewMessages[locale];

  const db = getDb();
  const categories = await listCategories(db);

  return (
    <div className="max-w-4xl space-y-6">
      {/* Encabezado */}
      <div className="border-b border-line pb-5">
        <div className="flex items-center gap-2 text-xs text-muted mb-2">
          <Link href="/admin" className="hover:underline hover:text-ink">
            {t.breadcrumbs.admin}
          </Link>
          <span>/</span>
          <Link href="/admin/products" className="hover:underline hover:text-ink">
            {t.breadcrumbs.products}
          </Link>
          <span>/</span>
          <span>{t.breadcrumbs.new}</span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {t.header.title}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t.header.description}
            </p>
          </div>
          <Link
            href="/admin/products"
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-brand hover:underline"
          >
            {t.header.backLink}
          </Link>
        </div>
      </div>

      {/* Formulario */}
      <NewProductForm t={t} locale={locale} categories={categories} />
    </div>
  );
}
