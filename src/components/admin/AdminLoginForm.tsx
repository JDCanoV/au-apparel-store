"use client";

import { useActionState } from "react";

import { login, type AdminAuthActionState } from "@/actions/admin-auth";
import type { AdminOrdersMessages } from "@/lib/i18n/messages/admin-orders";

const initialState: AdminAuthActionState = {
  error: null,
};

interface AdminLoginFormProps {
  t: AdminOrdersMessages["login"];
}

export function AdminLoginForm({ t }: AdminLoginFormProps) {
  const [state, formAction, isPending] = useActionState(login, initialState);

  return (
    <div className="mx-auto max-w-sm pt-8 px-4 sm:px-0">
      <div className="rounded-lg border border-line bg-white p-6 sm:p-8 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          {t.title}
        </p>
        <p className="mt-1 text-sm text-muted">
          {t.subtitle}
        </p>

        <form action={formAction} className="mt-6 space-y-4">
          {state?.error && (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {state.error}
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.emailLabel}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="mt-1 block w-full rounded-md border border-line px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium uppercase tracking-wider text-muted"
            >
              {t.passwordLabel}
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="mt-1 block w-full rounded-md border border-line px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded-md bg-brand px-4 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            {isPending ? t.submitting : t.submit}
          </button>
        </form>
      </div>
    </div>
  );
}
