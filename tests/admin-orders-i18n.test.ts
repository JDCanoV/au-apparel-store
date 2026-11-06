import { describe, expect, it } from "vitest";

import { adminOrdersMessages } from "../src/lib/i18n/messages/admin-orders";

describe("adminOrdersMessages dictionary", () => {
  it("provides complete translations for en and es", () => {
    expect(adminOrdersMessages.en).toBeDefined();
    expect(adminOrdersMessages.es).toBeDefined();

    const checkKeys = (enObj: Record<string, unknown>, esObj: Record<string, unknown>) => {
      for (const key of Object.keys(enObj)) {
        expect(esObj).toHaveProperty(key);
        const enVal = enObj[key];
        const esVal = esObj[key];
        expect(typeof esVal).toBe(typeof enVal);
        if (typeof enVal === "object" && enVal !== null) {
          checkKeys(enVal as Record<string, unknown>, esVal as Record<string, unknown>);
        }
      }
    };

    checkKeys(adminOrdersMessages.en, adminOrdersMessages.es);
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

    assertNoFunctions(adminOrdersMessages.en);
    assertNoFunctions(adminOrdersMessages.es);
  });
});
