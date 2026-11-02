import Link from "next/link";
import { eq } from "drizzle-orm";

import { removeCartItemFormAction } from "@/actions/cart";
import { ReferencePrice } from "@/components/ReferencePrice";
import { TransferCheckoutForm } from "@/components/TransferCheckoutForm";
import { getCartDetailed, getExistingCart } from "@/lib/cart";
import { getDb } from "@/lib/db";
import { shippingZones } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";
import { getFxRates } from "@/lib/fx";
import { formatAud } from "@/lib/money";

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

  const db = getDb();
  const [zones, rates] = await Promise.all([
    db
      .select({
        id: shippingZones.id,
        name: shippingZones.name,
        countries: shippingZones.countries,
        is_rest_of_world: shippingZones.is_rest_of_world,
        standard_cents: shippingZones.standard_cents,
        express_cents: shippingZones.express_cents,
        free_threshold_cents: shippingZones.free_threshold_cents,
        is_active: shippingZones.is_active,
      })
      .from(shippingZones)
      .where(eq(shippingZones.is_active, true)),
    getFxRates(),
  ]);

  const subtotalCents = lines.reduce(
    (sum, line) => sum + line.unitPriceCents * line.quantity,
    0,
  );

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Tu carrito</h1>

      <div className="space-y-3">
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

        <div className="flex flex-col items-end gap-1 px-1">
          <p className="text-sm font-medium">
            Subtotal: <span className="font-semibold">{formatAud(subtotalCents)}</span>
          </p>
          <ReferencePrice cents={subtotalCents} rates={rates} />
          <p className="text-xs text-neutral-500">Referencia aproximada. Se cobra en AUD.</p>
        </div>
      </div>

      <TransferCheckoutForm zones={zones} subtotalCents={subtotalCents} />
    </div>
  );
}
