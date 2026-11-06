import type { Metadata } from "next";
import Link from "next/link";

import {
  CategoriesList,
  CreateCategoryForm,
} from "@/components/admin/CategoryComponents";
import { listCategories } from "@/lib/admin-categories";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { adminCategoriesMessages } from "@/lib/i18n/messages/admin-categories";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];
  return {
    title: t.meta.categoriesTitle,
  };
}

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = adminCategoriesMessages[locale];

  const db = getDb();
  const allCategories = await listCategories(db);

  return (
    <div className="space-y-6">
      {/* Encabezado y Breadcrumbs */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <Link href="/admin" className="hover:underline hover:text-ink">
              {t.breadcrumbs.admin}
            </Link>
            <span>/</span>
            <span>{t.breadcrumbs.categories}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            {t.categoriesList.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t.categoriesList.description}
          </p>
        </div>
      </div>

      {/* Formulario Nueva Categoría */}
      <CreateCategoryForm t={t} />

      {/* Lista de Categorías */}
      <div className="space-y-4">
        <CategoriesList categories={allCategories} t={t} />
      </div>
    </div>
  );
}
