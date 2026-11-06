import { describe, expect, it } from "vitest";

import { homeMessages } from "../src/lib/i18n/messages/home";

describe("homeMessages dictionary", () => {
  it("provides complete translations for en and es matching keys", () => {
    expect(homeMessages.en).toBeDefined();
    expect(homeMessages.es).toBeDefined();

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

    checkKeys(homeMessages.en, homeMessages.es);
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

    assertNoFunctions(homeMessages.en);
    assertNoFunctions(homeMessages.es);
  });

  it("includes all required sections and action labels", () => {
    expect(homeMessages.en.hero.cta).toBe("Shop now");
    expect(homeMessages.es.hero.cta).toBe("Comprar ahora");

    expect(homeMessages.en.newIn.title).toBe("New in");
    expect(homeMessages.es.newIn.title).toBe("Novedades");
    expect(homeMessages.en.newIn.cta).toBe("View all");
    expect(homeMessages.es.newIn.cta).toBe("Ver todo");

    expect(homeMessages.es.benefits.bankTransfer.title).toContain("transferencia");
    expect(homeMessages.es.benefits.shipping.title).toContain("Australia");
    expect(homeMessages.es.benefits.gst.title).toContain("GST");
    expect(homeMessages.es.benefits.whatsapp.title).toContain("WhatsApp");
  });
});
