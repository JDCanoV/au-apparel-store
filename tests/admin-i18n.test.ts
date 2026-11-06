import { describe, expect, it } from "vitest";

import { adminCatalogMessages } from "../src/lib/i18n/messages/admin-catalog";
import { adminShippingMessages } from "../src/lib/i18n/messages/admin-shipping";

function checkKeysMatch(
  enObj: Record<string, unknown>,
  esObj: Record<string, unknown>,
  prefix = "",
) {
  for (const key of Object.keys(enObj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    expect(esObj, `Missing key in es: ${fullPath}`).toHaveProperty(key);
    const enVal = enObj[key];
    const esVal = esObj[key];
    expect(typeof esVal, `Type mismatch for key: ${fullPath}`).toBe(typeof enVal);
    if (typeof enVal === "object" && enVal !== null) {
      checkKeysMatch(
        enVal as Record<string, unknown>,
        esVal as Record<string, unknown>,
        fullPath,
      );
    }
  }
}

function assertNoFunctions(obj: Record<string, unknown>, prefix = "") {
  for (const [key, val] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    expect(typeof val, `Function found at ${fullPath}`).not.toBe("function");
    if (typeof val === "object" && val !== null) {
      assertNoFunctions(val as Record<string, unknown>, fullPath);
    }
  }
}

describe("adminCatalogMessages dictionary", () => {
  it("provides complete translations for en and es", () => {
    expect(adminCatalogMessages.en).toBeDefined();
    expect(adminCatalogMessages.es).toBeDefined();
    checkKeysMatch(adminCatalogMessages.en, adminCatalogMessages.es);
  });

  it("contains serializable values only (no functions)", () => {
    assertNoFunctions(adminCatalogMessages.en);
    assertNoFunctions(adminCatalogMessages.es);
  });
});

describe("adminShippingMessages dictionary", () => {
  it("provides complete translations for en and es", () => {
    expect(adminShippingMessages.en).toBeDefined();
    expect(adminShippingMessages.es).toBeDefined();
    checkKeysMatch(adminShippingMessages.en, adminShippingMessages.es);
  });

  it("contains serializable values only (no functions)", () => {
    assertNoFunctions(adminShippingMessages.en);
    assertNoFunctions(adminShippingMessages.es);
  });
});
