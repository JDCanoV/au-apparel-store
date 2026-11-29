import { describe, expect, it } from "vitest";

import {
  calcOrderTotals,
  formatAud,
  freeShippingNudge,
  gstFromInclusiveCents,
  itemsUntilFreeShipping,
  shippingCentsFor,
} from "../src/lib/money";
import { format } from "../src/lib/i18n/format";
import { productMessages } from "../src/lib/i18n/messages/product";

const config = { standardCents: 995, expressCents: 1495 };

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
  it("standard cobra con menos de 3 unidades", () => {
    expect(shippingCentsFor(0, "standard", config)).toBe(995);
    expect(shippingCentsFor(2, "standard", config)).toBe(995);
  });

  it("standard gratis con 3 o más unidades", () => {
    expect(shippingCentsFor(3, "standard", config)).toBe(0);
    expect(shippingCentsFor(5, "standard", config)).toBe(0);
  });

  it("express siempre cobra incluso con 5 o más unidades", () => {
    expect(shippingCentsFor(5, "express", config)).toBe(1495);
  });

  it("pickup siempre cobra 0 incluso con 1 unidad", () => {
    expect(shippingCentsFor(1, "pickup", config)).toBe(0);
  });
});

describe("itemsUntilFreeShipping", () => {
  it("calcula cuántas unidades faltan para envío gratis", () => {
    expect(itemsUntilFreeShipping(0)).toBe(3);
    expect(itemsUntilFreeShipping(2)).toBe(1);
    expect(itemsUntilFreeShipping(3)).toBe(0);
    expect(itemsUntilFreeShipping(7)).toBe(0);
  });
});

describe("calcOrderTotals", () => {
  it("cobra envío standard con 2 unidades", () => {
    const totals = calcOrderTotals(
      [
        { unitPriceCents: 10000, quantity: 1 },
        { unitPriceCents: 10000, quantity: 1 },
      ],
      "standard",
      config,
    );

    expect(totals.subtotalCents).toBe(20000);
    expect(totals.shippingCents).toBe(995);
    expect(totals.grandTotalCents).toBe(20995);
    expect(totals.gstTotalCents).toBe(Math.round(20995 / 11));
  });

  it("envío standard gratis con 3 unidades en una línea", () => {
    const totals = calcOrderTotals(
      [{ unitPriceCents: 1000, quantity: 3 }],
      "standard",
      config,
    );

    expect(totals.subtotalCents).toBe(3000);
    expect(totals.shippingCents).toBe(0);
    expect(totals.grandTotalCents).toBe(3000);
    expect(totals.gstTotalCents).toBe(Math.round(3000 / 11));
  });

  it("envío standard gratis con 3 unidades combinadas (1+2)", () => {
    const totals = calcOrderTotals(
      [
        { unitPriceCents: 5000, quantity: 1 },
        { unitPriceCents: 3000, quantity: 2 },
      ],
      "standard",
      config,
    );

    expect(totals.subtotalCents).toBe(11000);
    expect(totals.shippingCents).toBe(0);
    expect(totals.grandTotalCents).toBe(11000);
    expect(totals.gstTotalCents).toBe(1000);
  });

  it("express cobra tarifa express incluso con 5 unidades", () => {
    const totals = calcOrderTotals(
      [{ unitPriceCents: 2000, quantity: 5 }],
      "express",
      config,
    );

    expect(totals.subtotalCents).toBe(10000);
    expect(totals.shippingCents).toBe(1495);
    expect(totals.grandTotalCents).toBe(11495);
    expect(totals.gstTotalCents).toBe(Math.round(11495 / 11));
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

  it("pickup cobra envío 0 con 1 unidad y calcula total y GST correctamente", () => {
    const totals = calcOrderTotals(
      [{ unitPriceCents: 4995, quantity: 1 }],
      "pickup",
      config,
    );

    expect(totals.subtotalCents).toBe(4995);
    expect(totals.shippingCents).toBe(0);
    expect(totals.grandTotalCents).toBe(4995);
    expect(totals.gstTotalCents).toBe(gstFromInclusiveCents(4995));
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

describe("freeShippingNudge", () => {
  it("elige clave y parámetros con ahorro (995) para conteos 0, 1, 2, 3, 5", () => {
    const saving = formatAud(995);

    const n0 = freeShippingNudge(0, 995);
    expect(n0).toEqual({
      key: "emptyWithSaving",
      params: { min: 3, saving },
      savingText: saving,
    });
    expect(format(productMessages.en.shippingNudge[n0.key], n0.params)).toBe(
      `Get 3 items and shipping is FREE (save ${saving})`,
    );
    expect(format(productMessages.es.shippingNudge[n0.key], n0.params)).toBe(
      `Lleva 3 prendas y tu envío es GRATIS (ahorras ${saving})`,
    );

    const n1 = freeShippingNudge(1, 995);
    expect(n1).toEqual({
      key: "progressWithSaving",
      params: { count: 1, remaining: 2, saving },
      savingText: saving,
    });
    expect(format(productMessages.en.shippingNudge[n1.key], n1.params)).toBe(
      `You have 1 in your cart. Add 2 more and shipping is FREE (save ${saving})`,
    );
    expect(format(productMessages.es.shippingNudge[n1.key], n1.params)).toBe(
      `Ya tienes 1 en tu carrito. Lleva 2 más y tu envío es GRATIS (ahorras ${saving})`,
    );

    const n2 = freeShippingNudge(2, 995);
    expect(n2).toEqual({
      key: "progressWithSaving",
      params: { count: 2, remaining: 1, saving },
      savingText: saving,
    });

    for (const count of [3, 5]) {
      const unlocked = freeShippingNudge(count, 995);
      expect(unlocked).toEqual({
        key: "unlocked",
        params: {},
        savingText: null,
      });
      expect(
        format(productMessages.en.shippingNudge[unlocked.key], unlocked.params),
      ).toBe("Your shipping is already FREE! 🎉");
      expect(
        format(productMessages.es.shippingNudge[unlocked.key], unlocked.params),
      ).toBe("¡Tu envío ya es GRATIS! 🎉");
    }
  });

  it("omite el ahorro cuando savingCents es 0 para conteos 0, 1, 2, 3, 5", () => {
    const n0 = freeShippingNudge(0, 0);
    expect(n0).toEqual({
      key: "empty",
      params: { min: 3 },
      savingText: null,
    });
    expect(format(productMessages.en.shippingNudge[n0.key], n0.params)).toBe(
      "Get 3 items and shipping is FREE",
    );
    expect(format(productMessages.es.shippingNudge[n0.key], n0.params)).toBe(
      "Lleva 3 prendas y tu envío es GRATIS",
    );

    const n1 = freeShippingNudge(1, 0);
    expect(n1).toEqual({
      key: "progress",
      params: { count: 1, remaining: 2 },
      savingText: null,
    });
    expect(format(productMessages.en.shippingNudge[n1.key], n1.params)).toBe(
      "You have 1 in your cart. Add 2 more and shipping is FREE",
    );
    expect(format(productMessages.es.shippingNudge[n1.key], n1.params)).toBe(
      "Ya tienes 1 en tu carrito. Lleva 2 más y tu envío es GRATIS",
    );

    expect(freeShippingNudge(2, 0)).toEqual({
      key: "progress",
      params: { count: 2, remaining: 1 },
      savingText: null,
    });

    for (const count of [3, 5]) {
      expect(freeShippingNudge(count, 0)).toEqual({
        key: "unlocked",
        params: {},
        savingText: null,
      });
    }
  });
});
