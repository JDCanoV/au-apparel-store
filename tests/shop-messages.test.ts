import { describe, expect, it } from "vitest";

import { format } from "../src/lib/i18n/format";
import { shopMessages } from "../src/lib/i18n/messages/shop";

describe("shopMessages dictionary", () => {
  it("provides complete translations for en and es", () => {
    expect(shopMessages.en).toBeDefined();
    expect(shopMessages.es).toBeDefined();

    const checkKeys = (
      enObj: Record<string, unknown>,
      esObj: Record<string, unknown>,
    ) => {
      for (const key of Object.keys(enObj)) {
        expect(esObj).toHaveProperty(key);
        const enVal = enObj[key];
        const esVal = esObj[key];
        expect(typeof esVal).toBe(typeof enVal);
        if (typeof enVal === "object" && enVal !== null) {
          checkKeys(
            enVal as Record<string, unknown>,
            esVal as Record<string, unknown>,
          );
        }
      }
    };

    checkKeys(shopMessages.en, shopMessages.es);
  });

  it("contains serializable values only (no functions)", () => {
    const assertNoFunctions = (obj: Record<string, unknown>) => {
      for (const [, val] of Object.entries(obj)) {
        expect(typeof val).not.toBe("function");
        if (typeof val === "object" && val !== null) {
          assertNoFunctions(val as Record<string, unknown>);
        }
      }
    };

    assertNoFunctions(shopMessages.en);
    assertNoFunctions(shopMessages.es);
  });

  it("has expected badge strings", () => {
    expect(shopMessages.en.badges.new).toBe("New");
    expect(shopMessages.es.badges.new).toBe("Nuevo");
    expect(shopMessages.en.badges.soldOut).toBe("Sold out");
    expect(shopMessages.es.badges.soldOut).toBe("Agotado");
  });

  it("has expected page titles and reference notice", () => {
    expect(shopMessages.en.title).toBe("Shop all");
    expect(shopMessages.es.title).toBe("Toda la tienda");
    expect(shopMessages.en.referenceNotice).toBe(
      "Approximate reference. Charged in AUD.",
    );
    expect(shopMessages.es.referenceNotice).toBe(
      "Referencia aproximada. Se cobra en AUD.",
    );
  });

  it("formats from-price correctly with format() helper", () => {
    expect(format(shopMessages.en.price.from, { price: "$45.00" })).toBe(
      "From $45.00",
    );
    expect(format(shopMessages.es.price.from, { price: "$45.00" })).toBe(
      "Desde $45.00",
    );
  });

  it("provides translated setup notices", () => {
    expect(shopMessages.en.setup.dbNotConfiguredTitle).toBe("Catalog unavailable");
    expect(shopMessages.es.setup.dbNotConfiguredTitle).toBe(
      "Catálogo no disponible",
    );
    expect(shopMessages.en.setup.emptyTitle).toBe("No products");
    expect(shopMessages.es.setup.emptyTitle).toBe("Sin productos");
  });
});
