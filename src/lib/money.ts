/**
 * Reglas de dinero para Australia.
 * - TODO monto en centavos enteros (AUD). Nunca floats.
 * - Los precios de venta son GST-INCLUSIVO (obligación ACCC).
 */
export const GST_RATE = 0.1;

/** GST contenida en un monto GST-inclusivo: total / 11. */
export function gstFromInclusiveCents(inclusiveCents: number): number {
  return Math.round((inclusiveCents * GST_RATE) / (1 + GST_RATE));
}

export function formatAud(cents: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
  }).format(cents / 100);
}

export interface CartLine {
  unitPriceCents: number;
  quantity: number;
}

export const FREE_SHIPPING_MIN_ITEMS = 3;

export interface ShippingConfig {
  standardCents: number;
  expressCents: number;
}

export type ShippingMethod = "standard" | "express" | "pickup";

export function shippingCentsFor(
  itemCount: number,
  method: ShippingMethod,
  config: ShippingConfig,
): number {
  if (method === "pickup") return 0;
  if (method === "express") return config.expressCents;
  return itemCount >= FREE_SHIPPING_MIN_ITEMS ? 0 : config.standardCents;
}

export function itemsUntilFreeShipping(itemCount: number): number {
  return Math.max(0, FREE_SHIPPING_MIN_ITEMS - itemCount);
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  grandTotalCents: number;
  gstTotalCents: number;
}

/**
 * Calcula los totales del pedido. Debe llamarse SIEMPRE en el servidor con
 * precios leídos de la DB (nunca con precios enviados por el cliente).
 */
export function calcOrderTotals(
  lines: CartLine[],
  method: ShippingMethod,
  config: ShippingConfig,
  discountCents = 0,
): OrderTotals {
  const subtotalCents = lines.reduce(
    (sum, line) => sum + line.unitPriceCents * line.quantity,
    0,
  );
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const safeDiscount = Math.min(Math.max(discountCents, 0), subtotalCents);
  const shippingCents = shippingCentsFor(itemCount, method, config);
  const grandTotalCents = subtotalCents - safeDiscount + shippingCents;

  return {
    subtotalCents,
    discountCents: safeDiscount,
    shippingCents,
    grandTotalCents,
    gstTotalCents: gstFromInclusiveCents(grandTotalCents),
  };
}
