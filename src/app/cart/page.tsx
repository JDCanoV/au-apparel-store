import Link from "next/link";

import { removeCartItemFormAction } from "@/actions/cart";
import { startCheckout } from "@/actions/checkout";
import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { isDbConfigured, isStripeConfigured, shippingConfig } from "@/lib/env";
import { calcOrderTotals, formatAud } from "@/lib/money";

export const metadata = { title: "Carrito" };

// El carrito depende de la cookie del visitante: nunca debe prerenderizarse.
export const dynamic = "force-dynamic";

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

  const totals = calcOrderTotals(
    lines.map((l) => ({ unitPriceCents: l.unitPriceCents, quantity: l.quantity })),
    "standard",
    shippingConfig,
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
        <form action={startCheckout} className="space-y-4 rounded border border-neutral-200 bg-white p-5">
          <h2 className="font-medium">Datos de contacto</h2>
          <label className="block text-sm">
            Email
            <input
              type="email"
              name="email"
              required
              placeholder="vos@ejemplo.com.au"
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>

          <fieldset className="space-y-2 text-sm">
            <legend className="font-medium">Envío</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="shipping_method" value="standard" defaultChecked />
              Standard (2-6 días) — {totals.shippingCents === 0 ? "gratis" : formatAud(shippingConfig.standardCents)}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="shipping_method" value="express" />
              Express Post (1-2 días) — {formatAud(shippingConfig.expressCents)}
            </label>
            <p className="text-xs text-neutral-500">
              Envío gratis desde {formatAud(shippingConfig.freeThresholdCents)}.
            </p>
          </fieldset>

          {!isStripeConfigured && (
            <p className="text-xs text-amber-700">
              Configurá STRIPE_SECRET_KEY para habilitar el pago.
            </p>
          )}
          <button
            type="submit"
            disabled={!isStripeConfigured}
            className="w-full rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            Ir a pagar
          </button>
          <p className="text-xs text-neutral-500">
            La dirección se completa en el pago (Stripe Checkout). Al crear el pedido reservamos el
            stock por 30 minutos.
          </p>
        </form>

        <aside className="h-fit space-y-2 rounded border border-neutral-200 bg-white p-5 text-sm">
          <h2 className="font-medium">Resumen</h2>
          <Row label="Subtotal" value={formatAud(totals.subtotalCents)} />
          <Row label="Envío" value={totals.shippingCents === 0 ? "Gratis" : formatAud(totals.shippingCents)} />
          <div className="border-t border-neutral-200 pt-2">
            <Row label="Total" value={formatAud(totals.grandTotalCents)} strong />
            <p className="text-xs text-neutral-500">
              Incluye {formatAud(totals.gstTotalCents)} de GST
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
