"use client";

import { useActionState, useId, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  checkGiftCardAction,
  placeTransferOrder,
  type TransferCheckoutState,
} from "@/actions/transfer-checkout";
import { ReferencePrice } from "@/components/ReferencePrice";
import type { FxRates } from "@/lib/fx";
import { checkoutMessages, type CheckoutMessages } from "@/lib/i18n/messages/checkout";
import { format } from "@/lib/i18n/format";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import {
  formatAud,
  gstFromInclusiveCents,
  itemsUntilFreeShipping,
  shippingCentsFor,
  type ShippingMethod,
} from "@/lib/money";
import { resolveShippingZone, shippingConfigFromZone } from "@/lib/shipping";

export interface PublicShippingZone {
  id: string;
  name: string;
  countries: string[];
  is_rest_of_world: boolean;
  standard_cents: number;
  express_cents: number | null;
  is_active: boolean;
}

export interface TransferCheckoutFormProps {
  zones: PublicShippingZone[];
  subtotalCents: number;
  itemCount: number;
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
  isFullGiftCard,
}: {
  isPending: boolean;
  t: CheckoutMessages;
  isFullGiftCard: boolean;
}) {
  const { pending } = useFormStatus();
  const disabled = isPending || pending;

  return (
    <button
      type="submit"
      disabled={disabled}
      className="w-full rounded-md bg-brand py-3 px-4 text-sm font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px]"
    >
      {disabled
        ? t.submit.pending
        : isFullGiftCard
          ? t.submit.idleGiftCard
          : t.submit.idle}
    </button>
  );
}

const initialState: TransferCheckoutState = {};

export function TransferCheckoutForm({
  zones,
  subtotalCents,
  itemCount,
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

  const [giftCardInput, setGiftCardInput] = useState("");
  const [appliedGiftCard, setAppliedGiftCard] = useState<{
    code: string;
    balanceCents: number;
  } | null>(null);
  const [giftCardError, setGiftCardError] = useState<string | null>(null);
  const [isCheckingCard, setIsCheckingCard] = useState(false);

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
    const shippingCents = shippingCentsFor(
      itemCount,
      effectiveShippingMethod,
      shippingConfig,
    );
    const grandTotalCents = subtotalCents + shippingCents;
    return {
      subtotalCents,
      discountCents: 0,
      shippingCents,
      grandTotalCents,
      gstTotalCents: gstFromInclusiveCents(grandTotalCents),
    };
  }, [subtotalCents, itemCount, effectiveShippingMethod, shippingConfig]);

  const standardShippingCents = shippingCentsFor(
    itemCount,
    "standard",
    shippingConfig,
  );
  const remainingForFreeShipping = itemsUntilFreeShipping(itemCount);

  const appliedGiftCardAmount = appliedGiftCard
    ? Math.min(appliedGiftCard.balanceCents, totals.grandTotalCents)
    : 0;

  const remainingTransferAmount = Math.max(
    0,
    totals.grandTotalCents - appliedGiftCardAmount,
  );

  const isFullGiftCard =
    appliedGiftCard !== null && appliedGiftCardAmount === totals.grandTotalCents;

  const handleApplyGiftCard = async () => {
    if (!giftCardInput.trim()) return;
    setGiftCardError(null);
    setIsCheckingCard(true);
    try {
      const res = await checkGiftCardAction(giftCardInput.trim());
      if (res.success) {
        setAppliedGiftCard({ code: res.code, balanceCents: res.balanceCents });
        setGiftCardError(null);
      } else {
        setGiftCardError(res.error);
      }
    } catch {
      setGiftCardError(t.giftCard.invalidOrEmpty);
    } finally {
      setIsCheckingCard(false);
    }
  };

  const handleRemoveGiftCard = () => {
    setAppliedGiftCard(null);
    setGiftCardError(null);
    setGiftCardInput("");
  };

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

          {appliedGiftCard && (
            <>
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>{t.summary.giftCard}</span>
                <span>-{formatAud(appliedGiftCardAmount)}</span>
              </div>
              <div className="border-t border-line pt-2 flex justify-between font-semibold text-ink text-base">
                <span>{t.summary.totalToTransfer}</span>
                <span>{formatAud(remainingTransferAmount)}</span>
              </div>
            </>
          )}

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
        <input
          type="hidden"
          name="gift_card_code"
          value={appliedGiftCard?.code ?? ""}
        />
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
                {standardShippingCents === 0
                  ? t.shipping.free
                  : formatAud(standardShippingCents)}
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
            {remainingForFreeShipping === 0
              ? t.shipping.freeShippingUnlocked
              : format(t.shipping.addItemsForFreeShipping, {
                  count: remainingForFreeShipping,
                })}
          </p>
          {!expressAvailable && (
            <p className="text-xs text-muted leading-relaxed">
              {t.shipping.restOfWorldNotice}
            </p>
          )}
        </fieldset>

        {/* Sección: Tarjeta de regalo (opcional) */}
        <div className="space-y-3 pt-2">
          <div className="border-b border-line pb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-ink">
              {t.fields.giftCard}
            </h3>
            {appliedGiftCard && (
              <span className="text-xs font-medium text-emerald-700">
                {t.giftCard.applied}
              </span>
            )}
          </div>

          {!appliedGiftCard ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  id={`${formUid}-gift_card`}
                  type="text"
                  value={giftCardInput}
                  onChange={(e) => {
                    setGiftCardInput(e.target.value);
                    if (giftCardError) setGiftCardError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyGiftCard();
                    }
                  }}
                  placeholder={t.fields.giftCardPlaceholder}
                  aria-label={t.fields.giftCard}
                  className="flex-1 rounded-md border border-line py-2.5 px-3.5 text-sm uppercase font-mono text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={handleApplyGiftCard}
                  disabled={isCheckingCard || !giftCardInput.trim()}
                  className="rounded-md border border-brand bg-white px-4 py-2.5 text-sm font-medium text-brand hover:bg-brand/5 focus:outline-none focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px] transition shrink-0"
                >
                  {isCheckingCard ? t.giftCard.applying : t.giftCard.apply}
                </button>
              </div>

              {(giftCardError || state?.fieldErrors?.gift_card_code) && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {giftCardError || state?.fieldErrors?.gift_card_code}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50/50 p-3 text-sm">
              <div>
                <span className="font-mono font-semibold text-emerald-900">
                  {appliedGiftCard.code}
                </span>
                <p className="text-xs text-emerald-700 mt-0.5">
                  {format(t.giftCard.balance, {
                    amount: formatAud(appliedGiftCard.balanceCents),
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRemoveGiftCard}
                className="text-xs font-medium text-red-600 hover:text-red-700 underline min-h-[44px] px-2 flex items-center"
              >
                {t.giftCard.remove}
              </button>
            </div>
          )}
        </div>

        {/* Botón de confirmación */}
        <div className="pt-2 space-y-3">
          <SubmitButton
            isPending={isPending}
            t={t}
            isFullGiftCard={isFullGiftCard}
          />
          {!isFullGiftCard && (
            <p className="text-xs text-muted text-center leading-relaxed">
              {t.submit.notice}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
