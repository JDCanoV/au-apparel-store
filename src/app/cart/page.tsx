import Link from "next/link";
import { eq } from "drizzle-orm";

import { removeCartItemFormAction } from "@/actions/cart";
import { placeTransferOrder } from "@/actions/transfer-checkout";
import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { calcOrderTotals, formatAud } from "@/lib/money";
import { resolveShippingZone, shippingConfigFromZone } from "@/lib/shipping";

export const metadata = { title: "Carrito" };

// El carrito depende de la cookie del visitante: nunca debe prerenderizarse.
export const dynamic = "force-dynamic";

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

export default async function CartPage() {
  if (!isDbConfigured) {
    return (
      <div className="rounded border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
        Configurá <code>DATABASE_URL</code> para usar el carrito.
      </div>
    );
  }

  const cart = await getExistingCart();
  const lines = cart ? await getCartDetailed(cart.id) : [];

  if (lines.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Tu carrito está vacío</h1>
        <Link href="/shop" className="text-sm underline">
          Ver productos
        </Link>
      </div>
    );
  }

  const db = getDb();
  const zones = await db
    .select()
    .from(shippingZones)
    .where(eq(shippingZones.is_active, true));

  const auZone = resolveShippingZone(zones, "AU");
  const defaultShipping = auZone
    ? shippingConfigFromZone(auZone).config
    : {
        freeThresholdCents: 15000,
        standardCents: 995,
        expressCents: 1495,
      };

  const totals = calcOrderTotals(
    lines.map((l) => ({ unitPriceCents: l.unitPriceCents, quantity: l.quantity })),
    "standard",
    defaultShipping,
  );

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Tu carrito</h1>

      <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
        {lines.map((line) => (
          <li key={line.itemId} className="flex items-center justify-between gap-4 p-4 text-sm">
            <div>
              <p className="font-medium">{line.productTitle}</p>
              <p className="text-xs text-neutral-500">
                {line.variantTitle} · SKU {line.sku} · cantidad {line.quantity}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-medium">
                {formatAud(line.unitPriceCents * line.quantity)}
              </span>
              <form action={removeCartItemFormAction}>
                <input type="hidden" name="item_id" value={line.itemId} />
                <button type="submit" className="text-xs text-neutral-500 underline">
                  Quitar
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>

      <div className="grid gap-8 md:grid-cols-2">
        <form
          action={placeTransferOrder}
          className="space-y-5 rounded border border-neutral-200 bg-white p-6 text-sm"
        >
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
              required
              placeholder="Juan Pérez"
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-neutral-700">Email</span>
              <input
                type="email"
                name="email"
                required
                placeholder="juan@ejemplo.com.au"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-medium text-neutral-700">WhatsApp</span>
              <input
                type="tel"
                name="whatsapp"
                required
                placeholder="+61412345678"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
              <span className="block text-xs text-neutral-500 mt-0.5">
                Formato E.164 (ej: +61412345678)
              </span>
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
                required
                placeholder="Juan"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-medium text-neutral-700">Apellido</span>
              <input
                type="text"
                name="last_name"
                required
                placeholder="Pérez"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-medium text-neutral-700">País</span>
            <select
              name="country"
              required
              defaultValue="AU"
              className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-2 text-sm"
            >
              {COMMON_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-medium text-neutral-700">Dirección (calle y número)</span>
            <input
              type="text"
              name="line1"
              required
              placeholder="123 George St"
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block">
            <span className="font-medium text-neutral-700">Departamento / Unidad (opcional)</span>
            <input
              type="text"
              name="line2"
              placeholder="Apt 4B"
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-neutral-700">Suburbio</span>
              <input
                type="text"
                name="suburb"
                placeholder="Manly"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="font-medium text-neutral-700">Ciudad</span>
              <input
                type="text"
                name="city"
                placeholder="Sydney"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-neutral-700">Estado / Provincia</span>
              <input
                type="text"
                name="state"
                placeholder="NSW, VIC, etc."
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
              <span className="block text-xs text-neutral-500 mt-0.5">
                Para AU: NSW, VIC, QLD, WA, SA, TAS, ACT, NT
              </span>
            </label>

            <label className="block">
              <span className="font-medium text-neutral-700">Código postal</span>
              <input
                type="text"
                name="postcode"
                placeholder="2000"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
              <span className="block text-xs text-neutral-500 mt-0.5">
                4 dígitos para Australia
              </span>
            </label>
          </div>

          <fieldset className="space-y-2 border-t border-neutral-200 pt-4 text-sm">
            <legend className="font-semibold text-neutral-900">Método de envío</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="shipping_method" value="standard" defaultChecked />
              Standard (2-6 días hábiles) — {totals.shippingCents === 0 ? "gratis" : formatAud(defaultShipping.standardCents)}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="shipping_method" value="express" />
              Express Post (1-2 días hábiles) — {formatAud(defaultShipping.expressCents)}
            </label>
            <p className="text-xs text-neutral-500">
              Envío gratis desde {formatAud(defaultShipping.freeThresholdCents)} en compras para Australia. Para otros países aplica tarifa internacional.
            </p>
          </fieldset>

          <button
            type="submit"
            className="w-full rounded bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800"
          >
            Confirmar pedido por transferencia
          </button>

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
    </div>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={strong ? "font-medium" : "text-neutral-600"}>{label}</span>
      <span className={strong ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}
