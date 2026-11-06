"use client";

import { useActionState, useEffect, useRef } from "react";
import Link from "next/link";

import {
  createZoneAction,
  updateZoneAction,
  type ShippingZoneActionState,
} from "@/actions/admin-shipping-zones";
import type { AdminShippingMessages } from "@/lib/i18n/messages/admin-shipping";
import { formatCentsToAudInput } from "@/lib/money-input";

export interface ShippingZoneFormData {
  id?: string;
  name: string;
  countries: string[];
  is_rest_of_world: boolean;
  standard_cents: number;
  express_cents?: number | null;
  free_threshold_cents?: number | null;
  is_active: boolean;
  position: number;
}

interface ShippingZoneFormProps {
  zone?: ShippingZoneFormData | null;
  t: AdminShippingMessages;
}

export function ShippingZoneForm({ zone, t }: ShippingZoneFormProps) {
  const isEdit = Boolean(zone?.id);
  const formRef = useRef<HTMLFormElement>(null);

  const [state, formAction, isPending] = useActionState<ShippingZoneActionState, FormData>(
    isEdit ? updateZoneAction : createZoneAction,
    null,
  );

  useEffect(() => {
    if (state?.success && !isEdit) {
      formRef.current?.reset();
    }
  }, [state?.success, isEdit]);

  return (
    <form ref={formRef} action={formAction} className="space-y-6">
      {isEdit && zone?.id && <input type="hidden" name="id" value={zone.id} />}

      {state?.error && (
        <div
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          role="status"
        >
          {state.message || t.form.defaultSuccessMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Nombre */}
        <div className="sm:col-span-2">
          <label htmlFor="name" className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.form.nameLabel} <span className="text-red-500">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            maxLength={80}
            defaultValue={zone?.name ?? ""}
            disabled={isPending}
            placeholder={t.form.namePlaceholder}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
          {state?.fieldErrors?.name?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.name[0]}</p>
          )}
        </div>

        {/* Países */}
        <div className="sm:col-span-2">
          <label htmlFor="countries" className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.form.countriesLabel}
          </label>
          <input
            id="countries"
            name="countries"
            type="text"
            defaultValue={zone?.countries?.join(", ") ?? ""}
            disabled={isPending}
            placeholder={t.form.countriesPlaceholder}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
          <p className="mt-1 text-xs text-muted">
            {t.form.countriesHelp}
          </p>
          {state?.fieldErrors?.countries?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.countries[0]}</p>
          )}
        </div>

        {/* Resto del mundo */}
        <div className="sm:col-span-2 flex items-start gap-3">
          <div className="flex h-5 items-center">
            <input
              id="is_rest_of_world"
              name="is_rest_of_world"
              type="checkbox"
              defaultChecked={zone?.is_rest_of_world ?? false}
              disabled={isPending}
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
            />
          </div>
          <div className="text-sm">
            <label htmlFor="is_rest_of_world" className="font-medium text-ink cursor-pointer">
              {t.form.restOfWorldLabel}
            </label>
            <p className="text-xs text-muted">
              {t.form.restOfWorldHelp}
            </p>
            {state?.fieldErrors?.is_rest_of_world?.[0] && (
              <p className="mt-1 text-xs text-red-600">
                {state.fieldErrors.is_rest_of_world[0]}
              </p>
            )}
          </div>
        </div>

        {/* Envío Estándar */}
        <div>
          <label htmlFor="standard_price" className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.form.standardPriceLabel} <span className="text-red-500">*</span>
          </label>
          <div className="relative mt-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
              $
            </span>
            <input
              id="standard_price"
              name="standard_price"
              type="text"
              required
              defaultValue={zone ? formatCentsToAudInput(zone.standard_cents) : ""}
              disabled={isPending}
              placeholder={t.form.standardPricePlaceholder}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white pl-7 pr-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
          <p className="mt-1 text-xs text-muted">{t.form.standardPriceHelp}</p>
          {state?.fieldErrors?.standard_price?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.standard_price[0]}</p>
          )}
        </div>

        {/* Envío Express */}
        <div>
          <label htmlFor="express_price" className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.form.expressPriceLabel}
          </label>
          <div className="relative mt-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
              $
            </span>
            <input
              id="express_price"
              name="express_price"
              type="text"
              defaultValue={zone ? formatCentsToAudInput(zone.express_cents) : ""}
              disabled={isPending}
              placeholder={t.form.expressPricePlaceholder}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white pl-7 pr-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
          <p className="mt-1 text-xs text-muted">{t.form.expressPriceHelp}</p>
          {state?.fieldErrors?.express_price?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.express_price[0]}</p>
          )}
        </div>

        {/* Envío Gratis */}
        <div>
          <label htmlFor="free_threshold_price" className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.form.freeThresholdPriceLabel}
          </label>
          <div className="relative mt-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-muted">
              $
            </span>
            <input
              id="free_threshold_price"
              name="free_threshold_price"
              type="text"
              defaultValue={zone ? formatCentsToAudInput(zone.free_threshold_cents) : ""}
              disabled={isPending}
              placeholder={t.form.freeThresholdPricePlaceholder}
              className="block min-h-[44px] w-full rounded-md border border-line bg-white pl-7 pr-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
            />
          </div>
          <p className="mt-1 text-xs text-muted">{t.form.freeThresholdPriceHelp}</p>
          {state?.fieldErrors?.free_threshold_price?.[0] && (
            <p className="mt-1 text-xs text-red-600">
              {state.fieldErrors.free_threshold_price[0]}
            </p>
          )}
        </div>

        {/* Posición */}
        <div>
          <label htmlFor="position" className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.form.positionLabel}
          </label>
          <input
            id="position"
            name="position"
            type="number"
            step="1"
            defaultValue={zone?.position ?? 0}
            disabled={isPending}
            placeholder={t.form.positionPlaceholder}
            className="mt-1 block min-h-[44px] w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:opacity-50"
          />
          <p className="mt-1 text-xs text-muted">{t.form.positionHelp}</p>
          {state?.fieldErrors?.position?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.position[0]}</p>
          )}
        </div>

        {/* Zona Activa */}
        <div className="sm:col-span-2 flex items-start gap-3">
          <div className="flex h-5 items-center">
            <input
              id="is_active"
              name="is_active"
              type="checkbox"
              defaultChecked={zone ? zone.is_active : true}
              disabled={isPending}
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
            />
          </div>
          <div className="text-sm">
            <label htmlFor="is_active" className="font-medium text-ink cursor-pointer">
              {t.form.isActiveLabel}
            </label>
            <p className="text-xs text-muted">
              {t.form.isActiveHelp}
            </p>
            {state?.fieldErrors?.is_active?.[0] && (
              <p className="mt-1 text-xs text-red-600">{state.fieldErrors.is_active[0]}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        {isEdit ? (
          <Link
            href="/admin/shipping"
            className="text-xs font-medium text-muted hover:text-ink underline"
          >
            {t.form.backLink}
          </Link>
        ) : (
          <span />
        )}

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
        >
          {isPending
            ? isEdit
              ? t.form.savingChanges
              : t.form.creatingZone
            : isEdit
              ? t.form.saveChanges
              : t.form.createZone}
        </button>
      </div>
    </form>
  );
}
