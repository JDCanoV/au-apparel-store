import { describe, expect, it } from "vitest";

import { CategoryError, type CategoryErrorCode } from "../src/lib/admin-categories";
import { format } from "../src/lib/i18n/format";
import {
  adminCategoriesMessages,
  type AdminCategoriesMessages,
} from "../src/lib/i18n/messages/admin-categories";

function translateCategoryErrorForTest(
  err: CategoryError,
  t: AdminCategoriesMessages,
): string {
  if (err.code && t.actions[err.code]) {
    return t.actions[err.code];
  }
  return err.message;
}

describe("adminCategoriesMessages dictionary", () => {
  it("provides complete translations for en and es", () => {
    expect(adminCategoriesMessages.en).toBeDefined();
    expect(adminCategoriesMessages.es).toBeDefined();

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

    checkKeys(adminCategoriesMessages.en, adminCategoriesMessages.es);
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

    assertNoFunctions(adminCategoriesMessages.en);
    assertNoFunctions(adminCategoriesMessages.es);
  });

  it("translates every CategoryErrorCode in both en and es", () => {
    const errorCodes: CategoryErrorCode[] = [
      "NAME_REQUIRED",
      "NAME_EMPTY",
      "SLUG_INVALID",
      "SLUG_CONFLICT",
      "CATEGORY_NOT_FOUND",
      "PRODUCT_NOT_FOUND",
    ];

    for (const code of errorCodes) {
      expect(adminCategoriesMessages.en.actions[code]).toBeDefined();
      expect(adminCategoriesMessages.en.actions[code].length).toBeGreaterThan(0);
      expect(adminCategoriesMessages.es.actions[code]).toBeDefined();
      expect(adminCategoriesMessages.es.actions[code].length).toBeGreaterThan(0);

      const err = new CategoryError("Default msg", code);
      const translatedEn = translateCategoryErrorForTest(err, adminCategoriesMessages.en);
      const translatedEs = translateCategoryErrorForTest(err, adminCategoriesMessages.es);

      expect(translatedEn).toBe(adminCategoriesMessages.en.actions[code]);
      expect(translatedEs).toBe(adminCategoriesMessages.es.actions[code]);
    }
  });

  it("formats delete confirmation message with category name and product count", () => {
    const enTemplate = adminCategoriesMessages.en.categoriesList.itemActions.deleteConfirm;
    const esTemplate = adminCategoriesMessages.es.categoriesList.itemActions.deleteConfirm;

    const formattedEn = format(enTemplate, { name: "Pants", count: 3 });
    expect(formattedEn).toContain("Pants");
    expect(formattedEn).toContain("3");

    const formattedEs = format(esTemplate, { name: "Pantalones", count: 3 });
    expect(formattedEs).toContain("Pantalones");
    expect(formattedEs).toContain("3");
    expect(formattedEs).toContain("Los productos NO se borran");
  });

  it("has dashboard card translations matching required format", () => {
    expect(adminCategoriesMessages.en.dashboardCard.title).toBe("Categories");
    expect(adminCategoriesMessages.es.dashboardCard.title).toBe("Categorías");
    expect(adminCategoriesMessages.en.dashboardCard.action).toContain("→");
    expect(adminCategoriesMessages.es.dashboardCard.action).toContain("→");
  });
});
