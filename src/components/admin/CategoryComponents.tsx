"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";

import {
  createCategoryAction,
  deleteCategoryAction,
  setProductCategoriesAction,
  toggleCategoryActiveAction,
  updateCategoryAction,
  type AdminCategoryActionState,
} from "@/actions/admin-categories";
import type { CategoryWithProductCount } from "@/lib/admin-categories";
import { format } from "@/lib/i18n/format";
import type { AdminCategoriesMessages } from "@/lib/i18n/messages/admin-categories";

// ---------------------------------------------------------------------------
// 1. Status Badge
// ---------------------------------------------------------------------------
export function CategoryStatusBadge({
  isActive,
  t,
}: {
  isActive: boolean;
  t: AdminCategoriesMessages;
}) {
  if (isActive) {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
        {t.categoriesList.statusBadge.active}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted border border-line">
      {t.categoriesList.statusBadge.hidden}
    </span>
  );
}

// ---------------------------------------------------------------------------
// 2. Create Category Form
// ---------------------------------------------------------------------------
interface CreateCategoryFormProps {
  t: AdminCategoriesMessages;
}

export function CreateCategoryForm({ t }: CreateCategoryFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState<
    AdminCategoryActionState,
    FormData
  >(createCategoryAction, null);

  useEffect(() => {
    if (state?.success) {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
        {t.createCategoryForm.title}
      </h2>
      <p className="mt-1 text-xs text-muted">
        {t.createCategoryForm.description}
      </p>

      {state?.error && (
        <div
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      <form ref={formRef} action={formAction} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="create-cat-name"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.createCategoryForm.nameLabel}
            </label>
            <input
              id="create-cat-name"
              name="name"
              type="text"
              required
              maxLength={60}
              placeholder={t.createCategoryForm.namePlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="create-cat-name-es"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.createCategoryForm.nameEsLabel}
            </label>
            <input
              id="create-cat-name-es"
              name="nameEs"
              type="text"
              maxLength={60}
              placeholder={t.createCategoryForm.nameEsPlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="create-cat-slug"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.createCategoryForm.slugLabel}
            </label>
            <input
              id="create-cat-slug"
              name="slug"
              type="text"
              maxLength={60}
              placeholder={t.createCategoryForm.slugPlaceholder}
              disabled={isPending}
              className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
        >
          {isPending
            ? t.createCategoryForm.submittingButton
            : t.createCategoryForm.submitButton}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Inline Edit Form
// ---------------------------------------------------------------------------
interface InlineEditFormProps {
  category: CategoryWithProductCount;
  t: AdminCategoriesMessages;
  onCancel: () => void;
  onSuccess: () => void;
}

function InlineEditForm({ category, t, onCancel, onSuccess }: InlineEditFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCategoryActionState,
    FormData
  >(async (prev, formData) => {
    const res = await updateCategoryAction(prev, formData);
    if (res?.success) {
      onSuccess();
    }
    return res;
  }, null);

  return (
    <form action={formAction} className="space-y-3 p-4 bg-surface/40 rounded-md border border-line">
      <input type="hidden" name="categoryId" value={category.id} />

      {state?.error && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`edit-name-${category.id}`}
            className="block text-xs font-medium text-muted"
          >
            {t.editCategoryForm.nameLabel}
          </label>
          <input
            id={`edit-name-${category.id}`}
            name="name"
            type="text"
            required
            maxLength={60}
            defaultValue={category.name}
            disabled={isPending}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`edit-name-es-${category.id}`}
            className="block text-xs font-medium text-muted"
          >
            {t.editCategoryForm.nameEsLabel}
          </label>
          <input
            id={`edit-name-es-${category.id}`}
            name="nameEs"
            type="text"
            maxLength={60}
            defaultValue={category.name_es ?? ""}
            disabled={isPending}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`edit-slug-${category.id}`}
            className="block text-xs font-medium text-muted"
          >
            {t.editCategoryForm.slugLabel}
          </label>
          <input
            id={`edit-slug-${category.id}`}
            name="slug"
            type="text"
            required
            maxLength={60}
            defaultValue={category.slug}
            disabled={isPending}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-brand-hover transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isPending ? t.editCategoryForm.saving : t.editCategoryForm.save}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-semibold text-muted shadow-xs hover:bg-surface transition-colors disabled:opacity-50 cursor-pointer"
        >
          {t.editCategoryForm.cancel}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 4. Toggle Active Button Form
// ---------------------------------------------------------------------------
function ToggleActiveButton({
  category,
  t,
}: {
  category: CategoryWithProductCount;
  t: AdminCategoriesMessages;
}) {
  const [, formAction, isPending] = useActionState<
    AdminCategoryActionState,
    FormData
  >(toggleCategoryActiveAction, null);

  const nextActive = !category.is_active;

  return (
    <form action={formAction} className="inline-block">
      <input type="hidden" name="categoryId" value={category.id} />
      <input type="hidden" name="isActive" value={String(nextActive)} />
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-brand bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-xs hover:bg-brand/5 transition-colors disabled:opacity-50 cursor-pointer"
      >
        {isPending
          ? t.categoriesList.itemActions.updating
          : category.is_active
            ? t.categoriesList.itemActions.hide
            : t.categoriesList.itemActions.show}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 5. Delete Category Modal
// ---------------------------------------------------------------------------
interface DeleteCategoryModalProps {
  category: CategoryWithProductCount;
  t: AdminCategoriesMessages;
  onClose: () => void;
}

function DeleteCategoryModal({
  category,
  t,
  onClose,
}: DeleteCategoryModalProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCategoryActionState,
    FormData
  >(async (prev, formData) => {
    const res = await deleteCategoryAction(prev, formData);
    if (res?.success) {
      onClose();
    }
    return res;
  }, null);

  const confirmText = format(t.categoriesList.itemActions.deleteConfirm, {
    name: category.name,
    count: category.productCount,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-xl">
        <h3 id="delete-dialog-title" className="text-base font-bold text-ink">
          {t.categoriesList.itemActions.delete} &ldquo;{category.name}&rdquo;
        </h3>

        <p className="mt-3 text-sm text-ink leading-relaxed">
          {confirmText}
        </p>

        {state?.error && (
          <div
            className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            role="alert"
          >
            {state.error}
          </div>
        )}

        <form action={formAction} className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <input type="hidden" name="categoryId" value={category.id} />
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-xs font-semibold text-muted shadow-xs hover:bg-surface transition-colors disabled:opacity-50 cursor-pointer"
          >
            {t.editCategoryForm.cancel}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isPending
              ? t.categoriesList.itemActions.deleting
              : t.categoriesList.itemActions.delete}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Categories List (Mobile Cards + Desktop Table)
// ---------------------------------------------------------------------------
interface CategoriesListProps {
  categories: CategoryWithProductCount[];
  t: AdminCategoriesMessages;
}

export function CategoriesList({ categories, t }: CategoriesListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryWithProductCount | null>(null);

  if (categories.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-white p-8 text-center text-sm text-muted shadow-xs">
        {t.categoriesList.table.empty}
      </div>
    );
  }

  return (
    <>
      {deletingCategory && (
        <DeleteCategoryModal
          category={deletingCategory}
          t={t}
          onClose={() => setDeletingCategory(null)}
        />
      )}

      {/* Vista móvil (< md): Tarjetas */}
      <div className="space-y-4 md:hidden">
        {categories.map((cat) => {
          const isEditing = editingId === cat.id;

          if (isEditing) {
            return (
              <div key={cat.id} className="rounded-lg border border-line bg-white p-4 shadow-xs">
                <InlineEditForm
                  category={cat}
                  t={t}
                  onCancel={() => setEditingId(null)}
                  onSuccess={() => setEditingId(null)}
                />
              </div>
            );
          }

          return (
            <div
              key={cat.id}
              className="rounded-lg border border-line bg-white p-4 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-ink text-base">{cat.name}</h3>
                <CategoryStatusBadge isActive={cat.is_active} t={t} />
              </div>

              {cat.name_es && (
                <p className="text-xs text-muted">
                  <span className="font-medium text-ink">{t.categoriesList.table.nameEs}:</span> {cat.name_es}
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-mono">{cat.slug}</span>
                <span className="font-medium text-ink">
                  {cat.productCount} {t.categoriesList.table.productCount.toLowerCase()}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setEditingId(cat.id)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-xs hover:bg-surface transition-colors cursor-pointer"
                >
                  {t.categoriesList.itemActions.edit}
                </button>
                <ToggleActiveButton category={cat} t={t} />
                <button
                  type="button"
                  onClick={() => setDeletingCategory(cat)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 shadow-xs hover:bg-red-50 transition-colors cursor-pointer"
                >
                  {t.categoriesList.itemActions.delete}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Vista escritorio (>= md): Tabla */}
      <div className="hidden md:block overflow-x-auto rounded-lg border border-line bg-white shadow-xs">
        <table className="min-w-full divide-y divide-line text-left text-sm">
          <thead className="bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">
                {t.categoriesList.table.nameEn}
              </th>
              <th scope="col" className="px-4 py-3">
                {t.categoriesList.table.nameEs}
              </th>
              <th scope="col" className="px-4 py-3">
                {t.categoriesList.table.slug}
              </th>
              <th scope="col" className="px-4 py-3 text-center">
                {t.categoriesList.table.productCount}
              </th>
              <th scope="col" className="px-4 py-3 text-center">
                {t.categoriesList.table.status}
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                {t.categoriesList.table.actions}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-white">
            {categories.map((cat) => {
              const isEditing = editingId === cat.id;

              if (isEditing) {
                return (
                  <tr key={cat.id}>
                    <td colSpan={6} className="p-4">
                      <InlineEditForm
                        category={cat}
                        t={t}
                        onCancel={() => setEditingId(null)}
                        onSuccess={() => setEditingId(null)}
                      />
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={cat.id} className="hover:bg-surface/40 transition-colors">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                    {cat.name}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">
                    {cat.name_es || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                    {cat.slug}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-center font-mono font-medium text-ink">
                    {cat.productCount}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-center">
                    <CategoryStatusBadge isActive={cat.is_active} t={t} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(cat.id)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-xs hover:bg-surface transition-colors cursor-pointer"
                      >
                        {t.categoriesList.itemActions.edit}
                      </button>
                      <ToggleActiveButton category={cat} t={t} />
                      <button
                        type="button"
                        onClick={() => setDeletingCategory(cat)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 shadow-xs hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        {t.categoriesList.itemActions.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 7. Product Detail: Categories Section
// ---------------------------------------------------------------------------
interface ProductCategoriesFormProps {
  productId: string;
  categories: CategoryWithProductCount[];
  assignedCategoryIds: string[];
  t: AdminCategoriesMessages;
}

export function ProductCategoriesForm({
  productId,
  categories,
  assignedCategoryIds,
  t,
}: ProductCategoriesFormProps) {
  const [state, formAction, isPending] = useActionState<
    AdminCategoryActionState,
    FormData
  >(setProductCategoriesAction, null);

  return (
    <div className="rounded-lg border border-line bg-white p-6 shadow-xs space-y-4">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
          {t.productCategoriesSection.title}
        </h2>
        <p className="mt-1 text-xs text-muted">
          {t.productCategoriesSection.description}
        </p>
      </div>

      {state?.error && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {t.productCategoriesSection.successMessage}
        </div>
      )}

      {categories.length === 0 ? (
        <div className="rounded-md border border-dashed border-line p-4 text-center text-xs text-muted">
          <p>{t.productCategoriesSection.empty}</p>
          <div className="mt-2">
            <Link
              href="/admin/categories"
              className="inline-flex min-h-[44px] items-center text-xs font-medium text-brand hover:underline"
            >
              {t.productCategoriesSection.manageLink}
            </Link>
          </div>
        </div>
      ) : (
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="productId" value={productId} />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {categories.map((cat) => {
              const isChecked = assignedCategoryIds.includes(cat.id);
              return (
                <label
                  key={cat.id}
                  className="flex min-h-[44px] items-center gap-3 rounded-md border border-line bg-surface/30 px-3 py-2 text-xs font-medium text-ink hover:bg-surface transition-colors cursor-pointer"
                >
                  <input
                    type="checkbox"
                    name="categoryIds"
                    value={cat.id}
                    defaultChecked={isChecked}
                    disabled={isPending}
                    className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
                  />
                  <div className="flex flex-col">
                    <span className="font-medium text-ink">{cat.name}</span>
                    {cat.name_es && (
                      <span className="text-[11px] text-muted">
                        ({cat.name_es})
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-brand-hover transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isPending
                ? t.productCategoriesSection.savingButton
                : t.productCategoriesSection.saveButton}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
