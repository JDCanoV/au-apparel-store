"use client";

import { useActionState, useId, useMemo, useState, type InputHTMLAttributes } from "react";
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
  pickupAddress?: string | null;
  gstRegistered?: boolean;
  rates?: FxRates | null;
  t?: CheckoutMessages;
  locale?: Locale;
}

interface FormFieldProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  helpText?: string;
  error?: string;
  type?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
}

function FormField({
  id,
  name,
  label,
  value,
  onChange,
  placeholder,
  helpText,
  error,
  type = "text",
  inputMode,
  autoComplete,
}: FormFieldProps) {
  const describedBy = error ? `${id}-error` : helpText ? `${id}-help` : undefined;

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-medium uppercase tracking-wider text-ink mb-1.5"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`w-full rounded-md border py-3 px-3.5 text-sm text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-1 focus:ring-brand ${
          error ? "border-red-500" : "border-line"
        }`}
      />
      {helpText && (
        <span id={`${id}-help`} className="mt-1 block text-xs text-muted">
          {helpText}
        </span>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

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
  pickupAddress = null,
  gstRegistered = false,
  rates = null,
  t = checkoutMessages[DEFAULT_LOCALE],
}: TransferCheckoutFormProps) {
  const formUid = useId();
  const [state, formAction, isPending] = useActionState(
    placeTransferOrder,
    initialState,
  );

  const [deliveryMethod, setDeliveryMethod] = useState<"shipping" | "pickup">("shipping");
  const [shippingMethod, setShippingMethod] = useState<"standard" | "express">("standard");
  const isPickup = Boolean(pickupAddress) && deliveryMethod === "pickup";

  const [giftCardInput, setGiftCardInput] = useState("");
  const [appliedGiftCard, setAppliedGiftCard] = useState<{
    code: string;
    balanceCents: number;
  } | null>(null);
  const [giftCardError, setGiftCardError] = useState<string | null>(null);
  const [isCheckingCard, setIsCheckingCard] = useState(false);

  const [formValues, setFormValues] = useState({
    customer_name: "",
    whatsapp: "",
    line1: "",
    suburb: "",
    city: "",
    postcode: "",
  });

  const matchedZone = resolveShippingZone(zones, "AU");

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

  const effectiveShippingMethod = expressAvailable ? shippingMethod : "standard";
  const standardShippingCents = shippingCentsFor(itemCount, "standard", shippingConfig);

  const totals = useMemo(() => {
    const shippingCents = shippingCentsFor(
      itemCount,
      isPickup ? "pickup" : effectiveShippingMethod,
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
  }, [subtotalCents, itemCount, shippingConfig, isPickup, effectiveShippingMethod]);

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

          {gstRegistered && (
            <p className="text-right text-xs text-muted">
              {format(t.summary.gstIncluded, {
                gst: formatAud(totals.gstTotalCents),
              })}
            </p>
          )}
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

          <FormField
            id={`${formUid}-customer_name`}
            name="customer_name"
            label={t.fields.customerName}
            value={formValues.customer_name}
            onChange={handleInputChange}
            placeholder={t.fields.customerNamePlaceholder}
            autoComplete="name"
            error={state?.fieldErrors?.customer_name}
          />

          <FormField
            id={`${formUid}-whatsapp`}
            name="whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            label={t.fields.whatsapp}
            value={formValues.whatsapp}
            onChange={handleInputChange}
            placeholder={t.fields.whatsappPlaceholder}
            helpText={t.fields.whatsappHelp}
            error={state?.fieldErrors?.whatsapp}
          />
        </div>

        {/* Entrega: Envío vs Recoger el pedido (solo si hay pickupAddress) */}
        {pickupAddress ? (
          <fieldset className="space-y-3 pt-2">
            <legend className="w-full border-b border-line pb-2 text-xs font-semibold uppercase tracking-widest text-ink">
              {t.sections.delivery}
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  !isPickup
                    ? "border-brand bg-brand/5 text-ink"
                    : "border-line bg-white text-ink hover:bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="delivery_method"
                  value="shipping"
                  checked={!isPickup}
                  onChange={() => setDeliveryMethod("shipping")}
                  className="h-4 w-4 accent-[#502F1D]"
                />
                <span>{t.delivery.shipping}</span>
              </label>

              <label
                className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isPickup
                    ? "border-brand bg-brand/5 text-ink"
                    : "border-line bg-white text-ink hover:bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="delivery_method"
                  value="pickup"
                  checked={isPickup}
                  onChange={() => setDeliveryMethod("pickup")}
                  className="h-4 w-4 accent-[#502F1D]"
                />
                <span>{t.delivery.pickup}</span>
              </label>
            </div>
          </fieldset>
        ) : (
          <input type="hidden" name="delivery_method" value="shipping" />
        )}

        {isPickup ? (
          <div className="space-y-2.5 pt-2">
            <div className="border-b border-line pb-2">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-ink">
                {t.delivery.pickupLocation}
              </h3>
            </div>
            <div className="rounded-md border border-line bg-surface/50 p-4 space-y-1.5">
              <p className="font-medium text-ink">{pickupAddress}</p>
              <p className="text-xs text-muted leading-relaxed">
                {t.delivery.pickupNotice}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Sección: Dirección de Envío */}
            <div className="space-y-4 pt-2">
              <div className="border-b border-line pb-2">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-ink">
                  {t.sections.shipping}
                </h3>
              </div>

              <FormField
                id={`${formUid}-line1`}
                name="line1"
                label={t.fields.addressLine1}
                value={formValues.line1}
                onChange={handleInputChange}
                placeholder={t.fields.addressLine1Placeholder}
                autoComplete="street-address"
                error={state?.fieldErrors?.line1}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  id={`${formUid}-suburb`}
                  name="suburb"
                  label={t.fields.suburb}
                  value={formValues.suburb}
                  onChange={handleInputChange}
                  placeholder={t.fields.suburbPlaceholder}
                  autoComplete="address-level3"
                  error={state?.fieldErrors?.suburb}
                />

                <FormField
                  id={`${formUid}-city`}
                  name="city"
                  label={t.fields.city}
                  value={formValues.city}
                  onChange={handleInputChange}
                  placeholder={t.fields.cityPlaceholder}
                  autoComplete="address-level2"
                  error={state?.fieldErrors?.city}
                />
              </div>

              <FormField
                id={`${formUid}-postcode`}
                name="postcode"
                inputMode="numeric"
                autoComplete="postal-code"
                label={t.fields.postcode}
                value={formValues.postcode}
                onChange={handleInputChange}
                placeholder={t.fields.postcodePlaceholder}
                helpText={t.fields.postcodeHelp}
                error={state?.fieldErrors?.postcode}
              />
            </div>

            {/* Sección: Método de Envío */}
            <fieldset className="space-y-3 pt-2">
              <legend className="w-full border-b border-line pb-2 text-xs font-semibold uppercase tracking-widest text-ink">
                {t.sections.shippingMethod}
              </legend>

              <div className="space-y-2">
                <label
                  className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm transition-colors ${
                    effectiveShippingMethod === "standard"
                      ? "border-brand bg-brand/5 text-ink"
                      : "border-line bg-white text-ink hover:bg-surface"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="shipping_method"
                      value="standard"
                      checked={effectiveShippingMethod === "standard"}
                      onChange={() => setShippingMethod("standard")}
                      className="h-4 w-4 accent-[#502F1D]"
                    />
                    <span>{t.shipping.standard}</span>
                  </span>
                  <span className="font-medium text-ink">
                    {standardShippingCents === 0
                      ? t.shipping.free
                      : formatAud(standardShippingCents)}
                  </span>
                </label>

                {expressAvailable && (
                  <label
                    className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm transition-colors ${
                      effectiveShippingMethod === "express"
                        ? "border-brand bg-brand/5 text-ink"
                        : "border-line bg-white text-ink hover:bg-surface"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="shipping_method"
                        value="express"
                        checked={effectiveShippingMethod === "express"}
                        onChange={() => setShippingMethod("express")}
                        className="h-4 w-4 accent-[#502F1D]"
                      />
                      <span>{t.shipping.express}</span>
                    </span>
                    <span className="font-medium text-ink">
                      {formatAud(shippingConfig.expressCents)}
                    </span>
                  </label>
                )}
              </div>

              {state?.fieldErrors?.shipping_method && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {state.fieldErrors.shipping_method}
                </p>
              )}

              <p className="text-xs text-muted leading-relaxed">
                {remainingForFreeShipping === 0
                  ? effectiveShippingMethod === "express"
                    ? t.shipping.freeShippingStandardOnly
                    : t.shipping.freeShippingUnlocked
                  : format(t.shipping.addItemsForFreeShipping, {
                      count: remainingForFreeShipping,
                    })}
              </p>
            </fieldset>
          </>
        )}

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
