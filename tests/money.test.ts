import { describe, expect, it } from "vitest";

import {
  calcOrderTotals,
  formatAud,
  gstFromInclusiveCents,
  shippingCentsFor,
} from "../src/lib/money";

const config = { freeThresholdCents: 15000, standardCents: 995, expressCents: 1495 };

describe("gstFromInclusiveCents (GST incluido, regla AU = total / 11)", () => {
  it("extrae el 10% de un monto inclusivo", () => {
    expect(gstFromInclusiveCents(11000)).toBe(1000);
  });

  it("redondea al centavo", () => {
    expect(gstFromInclusiveCents(10000)).toBe(909);
  });

  it("monto cero", () => {
    expect(gstFromInclusiveCents(0)).toBe(0);
  });
});

describe("shippingCentsFor", () => {
  it("standard gratis sobre el umbral", () => {
    expect(shippingCentsFor(15000, "standard", config)).toBe(0);
    expect(shippingCentsFor(20000, "standard", config)).toBe(0);
  });

  it("standard cobra bajo el umbral", () => {
    expect(shippingCentsFor(14999, "standard", config)).toBe(995);
  });

  it("express siempre cobra", () => {
    expect(shippingCentsFor(50000, "express", config)).toBe(1495);
  });
});

describe("calcOrderTotals", () => {
  it("suma líneas y aplica envío standard", () => {
    const totals = calcOrderTotals(
      [
        { unitPriceCents: 5000, quantity: 2 },
        { unitPriceCents: 3000, quantity: 1 },
      ],
      "standard",
      config,
    );

    expect(totals.subtotalCents).toBe(13000);
    expect(totals.shippingCents).toBe(995);
    expect(totals.grandTotalCents).toBe(13995);
    expect(totals.gstTotalCents).toBe(1272);
  });

  it("envío gratis cuando el subtotal alcanza el umbral", () => {
    const totals = calcOrderTotals(
      [{ unitPriceCents: 15000, quantity: 1 }],
      "standard",
      config,
    );

    expect(totals.shippingCents).toBe(0);
    expect(totals.grandTotalCents).toBe(15000);
    expect(totals.gstTotalCents).toBe(1364);
  });

  it("el descuento no puede superar el subtotal", () => {
    const totals = calcOrderTotals(
      [{ unitPriceCents: 13000, quantity: 1 }],
      "standard",
      config,
      20000,
    );

    expect(totals.discountCents).toBe(13000);
    expect(totals.grandTotalCents).toBe(995); // solo envío
    expect(totals.gstTotalCents).toBe(90);
  });

  it("mantiene la identidad total = subtotal - descuento + envío", () => {
    const totals = calcOrderTotals(
      [{ unitPriceCents: 8995, quantity: 3 }],
      "express",
      config,
      1500,
    );

    expect(totals.grandTotalCents).toBe(
      totals.subtotalCents - totals.discountCents + totals.shippingCents,
    );
  });
});

describe("formatAud", () => {
  it("formatea en dólares australianos", () => {
    expect(formatAud(13995)).toContain("139.95");
  });
});
