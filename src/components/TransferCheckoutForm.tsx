"use client";

import { useActionState, useId, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  placeTransferOrder,
  type TransferCheckoutState,
} from "@/actions/transfer-checkout";
import { ReferencePrice } from "@/components/ReferencePrice";
import type { FxRates } from "@/lib/fx";
import { checkoutMessages, type CheckoutMessages } from "@/lib/i18n/messages/checkout";
import { format } from "@/lib/i18n/format";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { calcOrderTotals, formatAud, type ShippingMethod } from "@/lib/money";
import { resolveShippingZone, shippingConfigFromZone } from "@/lib/shipping";

export interface PublicShippingZone {
  id: string;
  name: string;
  countries: string[];
  is_rest_of_world: boolean;
  standard_cents: number;
  express_cents: number | null;
  free_threshold_cents: number | null;
  is_active: boolean;
}

export interface TransferCheckoutFormProps {
  zones: PublicShippingZone[];
  subtotalCents: number;
  rates?: FxRates | null;
  t?: CheckoutMessages;
  locale?: Locale;
}

const COMMON_COUNTRY_CODES = [
  "AU",
  "NZ",
  "US",
  "GB",
  "CA",
  "SG",
  "JP",
  "DE",
  "ES",
  "AR",
  "CL",
  "CO",
  "MX",
] as const;

function SubmitButton({
  isPending,
  t,
}: {
  isPending: boolean;
  t: CheckoutMessages;
}) {
  const { pending } = useFormStatus();
  const disabled = isPending || pending;

  return (
    <button
      type="submit"
      disabled={disabled}
      className="w-full rounded-md bg-brand py-3 px-4 text-sm font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      {disabled ? t.submit.pending : t.submit.idle}
    </button>
  );
}

const initialState: TransferCheckoutState = {};

export function TransferCheckoutForm({
  zones,
  subtotalCents,
  rates = null,
  t = checkoutMessages[DEFAULT_LOCALE],
  locale = DEFAULT_LOCALE,
}: TransferCheckoutFormProps) {
  const formUid = useId();
  const [state, formAction, isPending] = useActionState(
    placeTransferOrder,
    initialState,
  );

  const [country, setCountry] = useState("AU");
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>("standard");

  const [formValues, setFormValues] = useState({
    customer_name: "",
    email: "",
    whatsapp: "",
    first_name: "",
    last_name: "",
    line1: "",
    line2: "",
    suburb: "",
    city: "",
    state: "",
    postcode: "",
  });

  const matchedZone = resolveShippingZone(zones, country);

  const { config: shippingConfig, expressAvailable } = useMemo(() => {
    if (!matchedZone) {
      return {
        config: {
          standardCents: 0,
          expressCents: 0,
          freeThresholdCents: Number.MAX_SAFE_INTEGER,
        },
        expressAvailable: false,
      };
    }
    return shippingConfigFromZone(matchedZone);
  }, [matchedZone]);

  const effectiveShippingMethod: ShippingMethod = expressAvailable
    ? shippingMethod
    : "standard";

  const totals = useMemo(() => {
    return calcOrderTotals(
      [{ unitPriceCents: subtotalCents, quantity: 1 }],
      effectiveShippingMethod,
      shippingConfig,
    );
  }, [subtotalCents, effectiveShippingMethod, shippingConfig]);

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCountry = e.target.value;
    setCountry(newCountry);
    const zone = resolveShippingZone(zones, newCountry);
    const expressAvail = zone ? shippingConfigFromZone(zone).expressAvailable : false;
    if (!expressAvail && shippingMethod === "express") {
      setShippingMethod("standard");
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="space-y-6">
      {/* Resumen del pedido interactivo */}
      <aside className="rounded-lg border border-line bg-surface/50 p-5 sm:p-6 text-sm">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-ink mb-4">
          {t.sections.summary}
        </h2>
        <div className="space-y-2.5">
          <div className="flex justify-between text-muted">
            <span>{t.summary.subtotal}</span>
            <span className="font-medium text-ink">
              {formatAud(totals.subtotalCents)}
            </span>
          </div>

          {rates && (
            <div className="flex justify-end text-xs text-muted">
              <ReferencePrice cents={totals.subtotalCents} rates={rates} />
            </div>
          )}

          <div className="flex justify-between text-muted">
            <span>{t.summary.shipping}</span>
            <span className="font-medium text-ink">
              {totals.shippingCents === 0
                ? t.summary.free
                : formatAud(totals.shippingCents)}
            </span>
          </div>

          <div className="border-t border-line pt-3 flex justify-between font-medium text-ink">
            <span>{t.summary.total}</span>
            <span className="font-semibold text-base">
              {formatAud(totals.grandTotalCents)}
            </span>
          </div>

          <p className="text-right text-xs text-muted">
            {format(t.summary.gstIncluded, {
              gst: formatAud(totals.gstTotalCents),
            })}
          </p>
          <p className="text-right text-[11px] text-muted">
            {t.summary.approximateReference}
          </p>
        </div>
      </aside>

      {/* Formulario de Checkout */}
      <form
        action={formAction}
        className="space-y-6 rounded-lg border border-line bg-white p-5 sm:p-6 text-sm shadow-xs"
        noValidate
      >
        {state?.error && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
          >
            {state.error}
          </div>
        )}

        {/* Sección: Contacto */}
        <div className="space-y-4">
          <div className="border-b border-line pb-2">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-ink">
              {t.sections.contact}
            </h3>
          </div>

          <div>
            <label
              htmlFor={`${formUid}-customer_name`}
              className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.customerName}
            </label>
            <input
              id={`${formUid}-customer_name`}
              type="text"
              name="customer_name"
              value={formValues.customer_name}
              onChange={handleInputChange}
              placeholder={t.fields.customerNamePlaceholder}
              aria-invalid={Boolean(state?.fieldErrors?.customer_name)}
              aria-describedby={
                state?.fieldErrors?.customer_name
                  ? `${formUid}-customer_name-error`
                  : undefined
              }
              className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                state?.fieldErrors?.customer_name ? "border-red-500" : "border-line"
              }`}
            />
            {state?.fieldErrors?.customer_name && (
              <p
                id={`${formUid}-customer_name-error`}
                className="mt-1 text-xs font-medium text-red-600"
                role="alert"
              >
                {state.fieldErrors.customer_name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formUid}-email`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.email}
              </label>
              <input
                id={`${formUid}-email`}
                type="email"
                name="email"
                value={formValues.email}
                onChange={handleInputChange}
                placeholder={t.fields.emailPlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.email)}
                aria-describedby={
                  state?.fieldErrors?.email
                    ? `${formUid}-email-error`
                    : undefined
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.email ? "border-red-500" : "border-line"
                }`}
              />
              {state?.fieldErrors?.email && (
                <p
                  id={`${formUid}-email-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${formUid}-whatsapp`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.whatsapp}
              </label>
              <input
                id={`${formUid}-whatsapp`}
                type="tel"
                name="whatsapp"
                value={formValues.whatsapp}
                onChange={handleInputChange}
                placeholder={t.fields.whatsappPlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.whatsapp)}
                aria-describedby={
                  state?.fieldErrors?.whatsapp
                    ? `${formUid}-whatsapp-error`
                    : `${formUid}-whatsapp-help`
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.whatsapp ? "border-red-500" : "border-line"
                }`}
              />
              <span
                id={`${formUid}-whatsapp-help`}
                className="mt-1 block text-xs text-muted"
              >
                {t.fields.whatsappHelp}
              </span>
              {state?.fieldErrors?.whatsapp && (
                <p
                  id={`${formUid}-whatsapp-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.whatsapp}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sección: Dirección de Envío */}
        <div className="space-y-4 pt-2">
          <div className="border-b border-line pb-2">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-ink">
              {t.sections.shipping}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formUid}-first_name`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.firstName}
              </label>
              <input
                id={`${formUid}-first_name`}
                type="text"
                name="first_name"
                value={formValues.first_name}
                onChange={handleInputChange}
                placeholder={t.fields.firstNamePlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.first_name)}
                aria-describedby={
                  state?.fieldErrors?.first_name
                    ? `${formUid}-first_name-error`
                    : undefined
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.first_name ? "border-red-500" : "border-line"
                }`}
              />
              {state?.fieldErrors?.first_name && (
                <p
                  id={`${formUid}-first_name-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.first_name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${formUid}-last_name`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.lastName}
              </label>
              <input
                id={`${formUid}-last_name`}
                type="text"
                name="last_name"
                value={formValues.last_name}
                onChange={handleInputChange}
                placeholder={t.fields.lastNamePlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.last_name)}
                aria-describedby={
                  state?.fieldErrors?.last_name
                    ? `${formUid}-last_name-error`
                    : undefined
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.last_name ? "border-red-500" : "border-line"
                }`}
              />
              {state?.fieldErrors?.last_name && (
                <p
                  id={`${formUid}-last_name-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.last_name}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor={`${formUid}-country`}
              className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.country}
            </label>
            <select
              id={`${formUid}-country`}
              name="country"
              value={country}
              onChange={handleCountryChange}
              aria-invalid={Boolean(state?.fieldErrors?.country)}
              aria-describedby={
                state?.fieldErrors?.country ? `${formUid}-country-error` : undefined
              }
              className={`w-full rounded-md border bg-white py-3 px-3.5 text-sm text-ink transition focus:outline-none focus:ring-1 focus:ring-brand ${
                state?.fieldErrors?.country ? "border-red-500" : "border-line"
              }`}
            >
              {COMMON_COUNTRY_CODES.map((code) => {
                const countryName = t.countries[code] ?? code;
                return (
                  <option key={code} value={code}>
                    {countryName} ({code})
                  </option>
                );
              })}
            </select>
            {state?.fieldErrors?.country && (
              <p
                id={`${formUid}-country-error`}
                className="mt-1 text-xs font-medium text-red-600"
                role="alert"
              >
                {state.fieldErrors.country}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${formUid}-line1`}
              className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.addressLine1}
            </label>
            <input
              id={`${formUid}-line1`}
              type="text"
              name="line1"
              value={formValues.line1}
              onChange={handleInputChange}
              placeholder={t.fields.addressLine1Placeholder}
              aria-invalid={Boolean(state?.fieldErrors?.line1)}
              aria-describedby={
                state?.fieldErrors?.line1 ? `${formUid}-line1-error` : undefined
              }
              className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                state?.fieldErrors?.line1 ? "border-red-500" : "border-line"
              }`}
            />
            {state?.fieldErrors?.line1 && (
              <p
                id={`${formUid}-line1-error`}
                className="mt-1 text-xs font-medium text-red-600"
                role="alert"
              >
                {state.fieldErrors.line1}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${formUid}-line2`}
              className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
            >
              {t.fields.addressLine2}
            </label>
            <input
              id={`${formUid}-line2`}
              type="text"
              name="line2"
              value={formValues.line2}
              onChange={handleInputChange}
              placeholder={t.fields.addressLine2Placeholder}
              aria-invalid={Boolean(state?.fieldErrors?.line2)}
              aria-describedby={
                state?.fieldErrors?.line2 ? `${formUid}-line2-error` : undefined
              }
              className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                state?.fieldErrors?.line2 ? "border-red-500" : "border-line"
              }`}
            />
            {state?.fieldErrors?.line2 && (
              <p
                id={`${formUid}-line2-error`}
                className="mt-1 text-xs font-medium text-red-600"
                role="alert"
              >
                {state.fieldErrors.line2}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formUid}-suburb`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.suburb}
              </label>
              <input
                id={`${formUid}-suburb`}
                type="text"
                name="suburb"
                value={formValues.suburb}
                onChange={handleInputChange}
                placeholder={t.fields.suburbPlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.suburb)}
                aria-describedby={
                  state?.fieldErrors?.suburb ? `${formUid}-suburb-error` : undefined
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.suburb ? "border-red-500" : "border-line"
                }`}
              />
              {state?.fieldErrors?.suburb && (
                <p
                  id={`${formUid}-suburb-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.suburb}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${formUid}-city`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.city}
              </label>
              <input
                id={`${formUid}-city`}
                type="text"
                name="city"
                value={formValues.city}
                onChange={handleInputChange}
                placeholder={t.fields.cityPlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.city)}
                aria-describedby={
                  state?.fieldErrors?.city ? `${formUid}-city-error` : undefined
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.city ? "border-red-500" : "border-line"
                }`}
              />
              {state?.fieldErrors?.city && (
                <p
                  id={`${formUid}-city-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.city}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formUid}-state`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.state}
              </label>
              <input
                id={`${formUid}-state`}
                type="text"
                name="state"
                value={formValues.state}
                onChange={handleInputChange}
                placeholder={t.fields.statePlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.state)}
                aria-describedby={
                  state?.fieldErrors?.state
                    ? `${formUid}-state-error`
                    : `${formUid}-state-help`
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.state ? "border-red-500" : "border-line"
                }`}
              />
              <span id={`${formUid}-state-help`} className="mt-1 block text-xs text-muted">
                {t.fields.stateHelp}
              </span>
              {state?.fieldErrors?.state && (
                <p
                  id={`${formUid}-state-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.state}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${formUid}-postcode`}
                className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
              >
                {t.fields.postcode}
              </label>
              <input
                id={`${formUid}-postcode`}
                type="text"
                name="postcode"
                value={formValues.postcode}
                onChange={handleInputChange}
                placeholder={t.fields.postcodePlaceholder}
                aria-invalid={Boolean(state?.fieldErrors?.postcode)}
                aria-describedby={
                  state?.fieldErrors?.postcode
                    ? `${formUid}-postcode-error`
                    : `${formUid}-postcode-help`
                }
                className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
                  state?.fieldErrors?.postcode ? "border-red-500" : "border-line"
                }`}
              />
              <span
                id={`${formUid}-postcode-help`}
                className="mt-1 block text-xs text-muted"
              >
                {t.fields.postcodeHelp}
              </span>
              {state?.fieldErrors?.postcode && (
                <p
                  id={`${formUid}-postcode-error`}
                  className="mt-1 text-xs font-medium text-red-600"
                  role="alert"
                >
                  {state.fieldErrors.postcode}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sección: Método de Envío */}
        <fieldset className="space-y-3 pt-2">
          <legend className="border-b border-line pb-2 text-xs font-semibold uppercase tracking-widest text-ink w-full">
            {t.sections.shippingMethod}
          </legend>

          <label className="flex items-center gap-3 py-1 cursor-pointer min-h-[44px]">
            <input
              type="radio"
              name="shipping_method"
              value="standard"
              checked={effectiveShippingMethod === "standard"}
              onChange={() => setShippingMethod("standard")}
              className="accent-brand h-4 w-4"
            />
            <span className="text-sm text-ink">
              {t.shipping.standard} —{" "}
              <span className="font-medium">
                {totals.shippingCents === 0
                  ? t.shipping.free
                  : formatAud(shippingConfig.standardCents)}
              </span>
            </span>
          </label>

          {expressAvailable && (
            <label className="flex items-center gap-3 py-1 cursor-pointer min-h-[44px]">
              <input
                type="radio"
                name="shipping_method"
                value="express"
                checked={effectiveShippingMethod === "express"}
                onChange={() => setShippingMethod("express")}
                className="accent-brand h-4 w-4"
              />
              <span className="text-sm text-ink">
                {t.shipping.express} —{" "}
                <span className="font-medium">
                  {formatAud(shippingConfig.expressCents)}
                </span>
              </span>
            </label>
          )}

          {state?.fieldErrors?.shipping_method && (
            <p className="mt-1 text-xs font-medium text-red-600" role="alert">
              {state.fieldErrors.shipping_method}
            </p>
          )}

          <p className="text-xs text-muted leading-relaxed">
            {shippingConfig.freeThresholdCents < Number.MAX_SAFE_INTEGER
              ? format(t.shipping.freeThresholdNotice, {
                  threshold: formatAud(shippingConfig.freeThresholdCents),
                })
              : t.shipping.restOfWorldNotice}
          </p>
        </fieldset>

        {/* Botón de confirmación */}
        <div className="pt-2 space-y-3">
          <SubmitButton isPending={isPending} t={t} />
          <p className="text-xs text-muted text-center leading-relaxed">
            {t.submit.notice}
          </p>
        </div>
      </form>
    </div>
  );
}
