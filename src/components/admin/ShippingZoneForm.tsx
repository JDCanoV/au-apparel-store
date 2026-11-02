"use client";

import { useActionState, useEffect, useRef } from "react";
import Link from "next/link";

import {
  createZoneAction,
  updateZoneAction,
  type ShippingZoneActionState,
} from "@/actions/admin-shipping-zones";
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
}

export function ShippingZoneForm({ zone }: ShippingZoneFormProps) {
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
          {state.message || "Zona guardada exitosamente."}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Nombre */}
        <div className="sm:col-span-2">
          <label htmlFor="name" className="block text-sm font-medium text-neutral-900">
            Nombre de la zona <span className="text-red-500">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            maxLength={80}
            defaultValue={zone?.name ?? ""}
            disabled={isPending}
            placeholder="Ej: Australia, Nueva Zelanda, Europa"
            className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
          />
          {state?.fieldErrors?.name?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.name[0]}</p>
          )}
        </div>

        {/* Países */}
        <div className="sm:col-span-2">
          <label htmlFor="countries" className="block text-sm font-medium text-neutral-900">
            Países (códigos ISO-2)
          </label>
          <input
            id="countries"
            name="countries"
            type="text"
            defaultValue={zone?.countries?.join(", ") ?? ""}
            disabled={isPending}
            placeholder="Ej: AU, NZ, US, GB"
            className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
          />
          <p className="mt-1 text-xs text-neutral-500">
            Códigos de 2 letras mayúsculas separados por coma. Obligatorio si no es Resto del mundo.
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
              className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900"
            />
          </div>
          <div className="text-sm">
            <label htmlFor="is_rest_of_world" className="font-medium text-neutral-900">
              ¿Es la zona &quot;Resto del mundo&quot;?
            </label>
            <p className="text-xs text-neutral-500">
              Solo puede existir una zona activa como Resto del mundo. Servirá de respaldo para países no listados explícitamente.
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
          <label htmlFor="standard_price" className="block text-sm font-medium text-neutral-900">
            Envío Estándar (AUD) <span className="text-red-500">*</span>
          </label>
          <div className="relative mt-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-neutral-500">
              $
            </span>
            <input
              id="standard_price"
              name="standard_price"
              type="text"
              required
              defaultValue={zone ? formatCentsToAudInput(zone.standard_cents) : ""}
              disabled={isPending}
              placeholder="9.95"
              className="block w-full rounded-md border border-neutral-300 pl-7 pr-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>
          <p className="mt-1 text-xs text-neutral-500">Monto en dólares (ej. 9.95 o 12.50).</p>
          {state?.fieldErrors?.standard_price?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.standard_price[0]}</p>
          )}
        </div>

        {/* Envío Express */}
        <div>
          <label htmlFor="express_price" className="block text-sm font-medium text-neutral-900">
            Envío Express (AUD, opcional)
          </label>
          <div className="relative mt-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-neutral-500">
              $
            </span>
            <input
              id="express_price"
              name="express_price"
              type="text"
              defaultValue={zone ? formatCentsToAudInput(zone.express_cents) : ""}
              disabled={isPending}
              placeholder="14.95"
              className="block w-full rounded-md border border-neutral-300 pl-7 pr-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>
          <p className="mt-1 text-xs text-neutral-500">Dejar en blanco si no hay envío express.</p>
          {state?.fieldErrors?.express_price?.[0] && (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.express_price[0]}</p>
          )}
        </div>

        {/* Envío Gratis */}
        <div>
          <label htmlFor="free_threshold_price" className="block text-sm font-medium text-neutral-900">
            Envío gratis a partir de (AUD, opcional)
          </label>
          <div className="relative mt-1">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-neutral-500">
              $
            </span>
            <input
              id="free_threshold_price"
              name="free_threshold_price"
              type="text"
              defaultValue={zone ? formatCentsToAudInput(zone.free_threshold_cents) : ""}
              disabled={isPending}
              placeholder="150.00"
              className="block w-full rounded-md border border-neutral-300 pl-7 pr-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
            />
          </div>
          <p className="mt-1 text-xs text-neutral-500">Dejar en blanco si no aplica envío gratis.</p>
          {state?.fieldErrors?.free_threshold_price?.[0] && (
            <p className="mt-1 text-xs text-red-600">
              {state.fieldErrors.free_threshold_price[0]}
            </p>
          )}
        </div>

        {/* Posición */}
        <div>
          <label htmlFor="position" className="block text-sm font-medium text-neutral-900">
            Posición (orden de evaluación)
          </label>
          <input
            id="position"
            name="position"
            type="number"
            step="1"
            defaultValue={zone?.position ?? 0}
            disabled={isPending}
            placeholder="0"
            className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-xs focus:border-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 disabled:opacity-50"
          />
          <p className="mt-1 text-xs text-neutral-500">Entero (0, 1, 2...) para ordenar las zonas.</p>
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
              className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900"
            />
          </div>
          <div className="text-sm">
            <label htmlFor="is_active" className="font-medium text-neutral-900">
              Zona activa
            </label>
            <p className="text-xs text-neutral-500">
              Desmarca esta opción para desactivar la zona sin eliminar su historial.
            </p>
            {state?.fieldErrors?.is_active?.[0] && (
              <p className="mt-1 text-xs text-red-600">{state.fieldErrors.is_active[0]}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-neutral-200 pt-5">
        {isEdit ? (
          <Link
            href="/admin/shipping"
            className="text-sm font-medium text-neutral-600 hover:text-neutral-900"
          >
            ← Volver a Zonas de envío
          </Link>
        ) : (
          <span />
        )}

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50"
        >
          {isPending
            ? isEdit
              ? "Guardando cambios..."
              : "Creando zona..."
            : isEdit
              ? "Guardar cambios"
              : "Crear zona"}
        </button>
      </div>
    </form>
  );
}
