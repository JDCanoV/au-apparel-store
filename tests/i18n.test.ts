import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, localeSchema } from "../src/lib/i18n/config";
import { format } from "../src/lib/i18n/format";
import { commonMessages } from "../src/lib/i18n/messages/common";

describe("i18n config", () => {
  it("defines supported locales, default locale and cookie name", () => {
    expect(LOCALES).toEqual(["en", "es"]);
    expect(DEFAULT_LOCALE).toBe("en");
    expect(LOCALE_COOKIE).toBe("lang");
  });

  it("validates valid locales with localeSchema", () => {
    expect(localeSchema.safeParse("en").success).toBe(true);
    expect(localeSchema.safeParse("es").success).toBe(true);
  });

  it("rejects invalid locales with localeSchema", () => {
    expect(localeSchema.safeParse("fr").success).toBe(false);
    expect(localeSchema.safeParse("").success).toBe(false);
    expect(localeSchema.safeParse(null).success).toBe(false);
    expect(localeSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("i18n format helper", () => {
  it("replaces single placeholder", () => {
    expect(format("Hello {name}!", { name: "World" })).toBe("Hello World!");
  });

  it("replaces multiple placeholders", () => {
    expect(
      format("User {name} has {count} points", { name: "Alex", count: 42 }),
    ).toBe("User Alex has 42 points");
  });

  it("handles numeric values including 0", () => {
    expect(format("Cart: {count}", { count: 0 })).toBe("Cart: 0");
  });

  it("leaves absent placeholders intact in output", () => {
    expect(
      format("Hello {name}, your role is {role}", { name: "Sam" }),
    ).toBe("Hello Sam, your role is {role}");
  });

  it("returns template untouched when vars are omitted or empty", () => {
    expect(format("Static string")).toBe("Static string");
    expect(format("Template with {placeholder}", {})).toBe(
      "Template with {placeholder}",
    );
  });
});

describe("commonMessages dictionary", () => {
  it("provides complete translations for en and es", () => {
    expect(commonMessages.en).toBeDefined();
    expect(commonMessages.es).toBeDefined();

    // Verify all keys match between en and es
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

    checkKeys(commonMessages.en, commonMessages.es);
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

    assertNoFunctions(commonMessages.en);
    assertNoFunctions(commonMessages.es);
  });
});
