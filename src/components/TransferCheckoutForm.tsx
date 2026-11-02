"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  placeTransferOrder,
  type TransferCheckoutState,
} from "@/actions/transfer-checkout";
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
}

const COMMON_COUNTRIES = [
  { code: "AU", name: "Australia" },
  { code: "NZ", name: "Nueva Zelanda" },
  { code: "US", name: "Estados Unidos" },
  { code: "GB", name: "Reino Unido" },
  { code: "CA", name: "Canadá" },
  { code: "SG", name: "Singapur" },
  { code: "JP", name: "Japón" },
  { code: "DE", name: "Alemania" },
  { code: "ES", name: "España" },
  { code: "AR", name: "Argentina" },
  { code: "CL", name: "Chile" },
  { code: "CO", name: "Colombia" },
  { code: "MX", name: "México" },
];

function SubmitButton({ isPending }: { isPending: boolean }) {
  const { pending } = useFormStatus();
  const disabled = isPending || pending;

  return (
    <button
      type="submit"
      disabled={disabled}
      className="w-full rounded bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {disabled ? "Confirmando pedido..." : "Confirmar pedido por transferencia"}
    </button>
  );
}

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between">
      <span className={strong ? "font-medium" : "text-neutral-600"}>{label}</span>
      <span className={strong ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}

const initialState: TransferCheckoutState = {};

export function TransferCheckoutForm({
  zones,
  subtotalCents,
}: TransferCheckoutFormProps) {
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

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const { name, value } = e.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <form
        action={formAction}
        className="space-y-5 rounded border border-neutral-200 bg-white p-6 text-sm"
      >
        {state?.error && (
          <div
            role="alert"
            className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {state.error}
          </div>
        )}

        <div>
          <h2 className="text-base font-semibold text-neutral-900">Datos de contacto</h2>
          <p className="text-xs text-neutral-500">
            Te enviaremos los detalles del pedido y la confirmación a este contacto.
          </p>
        </div>

        <label className="block">
          <span className="font-medium text-neutral-700">Nombre completo</span>
          <input
            type="text"
            name="customer_name"
            value={formValues.customer_name}
            onChange={handleInputChange}
            placeholder="Juan Pérez"
            className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
              state?.fieldErrors?.customer_name
                ? "border-red-500"
                : "border-neutral-300"
            }`}
          />
          {state?.fieldErrors?.customer_name && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {state.fieldErrors.customer_name}
            </p>
          )}
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="font-medium text-neutral-700">Email</span>
            <input
              type="email"
              name="email"
              value={formValues.email}
              onChange={handleInputChange}
              placeholder="juan@ejemplo.com.au"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.email ? "border-red-500" : "border-neutral-300"
              }`}
            />
            {state?.fieldErrors?.email && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.email}
              </p>
            )}
          </label>

          <label className="block">
            <span className="font-medium text-neutral-700">WhatsApp</span>
            <input
              type="tel"
              name="whatsapp"
              value={formValues.whatsapp}
              onChange={handleInputChange}
              placeholder="+61412345678"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.whatsapp ? "border-red-500" : "border-neutral-300"
              }`}
            />
            <span className="block text-xs text-neutral-500 mt-0.5">
              Formato E.164 (ej: +61412345678)
            </span>
            {state?.fieldErrors?.whatsapp && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.whatsapp}
              </p>
            )}
          </label>
        </div>

        <div className="border-t border-neutral-200 pt-4">
          <h2 className="text-base font-semibold text-neutral-900">Dirección de envío</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="font-medium text-neutral-700">Nombre</span>
            <input
              type="text"
              name="first_name"
              value={formValues.first_name}
              onChange={handleInputChange}
              placeholder="Juan"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.first_name ? "border-red-500" : "border-neutral-300"
              }`}
            />
            {state?.fieldErrors?.first_name && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.first_name}
              </p>
            )}
          </label>

          <label className="block">
            <span className="font-medium text-neutral-700">Apellido</span>
            <input
              type="text"
              name="last_name"
              value={formValues.last_name}
              onChange={handleInputChange}
              placeholder="Pérez"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.last_name ? "border-red-500" : "border-neutral-300"
              }`}
            />
            {state?.fieldErrors?.last_name && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.last_name}
              </p>
            )}
          </label>
        </div>

        <label className="block">
          <span className="font-medium text-neutral-700">País</span>
          <select
            name="country"
            value={country}
            onChange={handleCountryChange}
            className={`mt-1 w-full rounded border bg-white px-3 py-2 text-sm ${
              state?.fieldErrors?.country ? "border-red-500" : "border-neutral-300"
            }`}
          >
            {COMMON_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
          {state?.fieldErrors?.country && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {state.fieldErrors.country}
            </p>
          )}
        </label>

        <label className="block">
          <span className="font-medium text-neutral-700">Dirección (calle y número)</span>
          <input
            type="text"
            name="line1"
            value={formValues.line1}
            onChange={handleInputChange}
            placeholder="123 George St"
            className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
              state?.fieldErrors?.line1 ? "border-red-500" : "border-neutral-300"
            }`}
          />
          {state?.fieldErrors?.line1 && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {state.fieldErrors.line1}
            </p>
          )}
        </label>

        <label className="block">
          <span className="font-medium text-neutral-700">
            Departamento / Unidad (opcional)
          </span>
          <input
            type="text"
            name="line2"
            value={formValues.line2}
            onChange={handleInputChange}
            placeholder="Apt 4B"
            className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
              state?.fieldErrors?.line2 ? "border-red-500" : "border-neutral-300"
            }`}
          />
          {state?.fieldErrors?.line2 && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {state.fieldErrors.line2}
            </p>
          )}
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="font-medium text-neutral-700">Suburbio</span>
            <input
              type="text"
              name="suburb"
              value={formValues.suburb}
              onChange={handleInputChange}
              placeholder="Manly"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.suburb ? "border-red-500" : "border-neutral-300"
              }`}
            />
            {state?.fieldErrors?.suburb && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.suburb}
              </p>
            )}
          </label>

          <label className="block">
            <span className="font-medium text-neutral-700">Ciudad</span>
            <input
              type="text"
              name="city"
              value={formValues.city}
              onChange={handleInputChange}
              placeholder="Sydney"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.city ? "border-red-500" : "border-neutral-300"
              }`}
            />
            {state?.fieldErrors?.city && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.city}
              </p>
            )}
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="font-medium text-neutral-700">Estado / Provincia</span>
            <input
              type="text"
              name="state"
              value={formValues.state}
              onChange={handleInputChange}
              placeholder="NSW, VIC, etc."
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.state ? "border-red-500" : "border-neutral-300"
              }`}
            />
            <span className="block text-xs text-neutral-500 mt-0.5">
              Para AU: NSW, VIC, QLD, WA, SA, TAS, ACT, NT
            </span>
            {state?.fieldErrors?.state && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.state}
              </p>
            )}
          </label>

          <label className="block">
            <span className="font-medium text-neutral-700">Código postal</span>
            <input
              type="text"
              name="postcode"
              value={formValues.postcode}
              onChange={handleInputChange}
              placeholder="2000"
              className={`mt-1 w-full rounded border px-3 py-2 text-sm ${
                state?.fieldErrors?.postcode ? "border-red-500" : "border-neutral-300"
              }`}
            />
            <span className="block text-xs text-neutral-500 mt-0.5">
              4 dígitos para Australia
            </span>
            {state?.fieldErrors?.postcode && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {state.fieldErrors.postcode}
              </p>
            )}
          </label>
        </div>

        <fieldset className="space-y-2 border-t border-neutral-200 pt-4 text-sm">
          <legend className="font-semibold text-neutral-900">Método de envío</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="shipping_method"
              value="standard"
              checked={effectiveShippingMethod === "standard"}
              onChange={() => setShippingMethod("standard")}
            />
            Standard (2-6 días hábiles) —{" "}
            {totals.shippingCents === 0
              ? "gratis"
              : formatAud(shippingConfig.standardCents)}
          </label>
          {expressAvailable && (
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="shipping_method"
                value="express"
                checked={effectiveShippingMethod === "express"}
                onChange={() => setShippingMethod("express")}
              />
              Express Post (1-2 días hábiles) — {formatAud(shippingConfig.expressCents)}
            </label>
          )}
          {state?.fieldErrors?.shipping_method && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {state.fieldErrors.shipping_method}
            </p>
          )}
          <p className="text-xs text-neutral-500">
            {shippingConfig.freeThresholdCents < Number.MAX_SAFE_INTEGER
              ? `Envío gratis desde ${formatAud(shippingConfig.freeThresholdCents)} en compras para Australia. Para otros países aplica tarifa internacional.`
              : "Tarifa plana internacional. Envío express no disponible para este destino."}
          </p>
        </fieldset>

        <SubmitButton isPending={isPending} />

        <p className="text-xs text-neutral-500">
          Al confirmar el pedido reservamos el stock por 24 horas y te mostramos los datos bancarios para realizar la transferencia en AUD.
        </p>
      </form>

      <aside className="h-fit space-y-3 rounded border border-neutral-200 bg-white p-6 text-sm">
        <h2 className="text-base font-semibold text-neutral-900">Resumen</h2>
        <Row label="Subtotal" value={formatAud(totals.subtotalCents)} />
        <Row
          label="Envío estimado"
          value={totals.shippingCents === 0 ? "Gratis" : formatAud(totals.shippingCents)}
        />
        <div className="border-t border-neutral-200 pt-3">
          <Row label="Total estimado" value={formatAud(totals.grandTotalCents)} strong />
          <p className="mt-1 text-xs text-neutral-500">
            Incluye {formatAud(totals.gstTotalCents)} de GST (10%)
          </p>
        </div>
      </aside>
    </div>
  );
}
