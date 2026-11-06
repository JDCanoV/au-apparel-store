import { describe, expect, it } from "vitest";

import { CatalogError } from "../src/lib/admin-catalog";
import { adminCatalogMessages } from "../src/lib/i18n/messages/admin-catalog";
import { adminShippingMessages } from "../src/lib/i18n/messages/admin-shipping";
import { MoneyInputError, parseAudToCents } from "../src/lib/money-input";
import { validateImageFileCode } from "../src/lib/product-images";

describe("CatalogError with error codes", () => {
  it("stores code on the error instance", () => {
    const err = new CatalogError("El SKU es obligatorio", "SKU_REQUIRED");
    expect(err.code).toBe("SKU_REQUIRED");
    expect(err.message).toBe("El SKU es obligatorio");
    expect(err.name).toBe("CatalogError");
  });

  it("translates code via adminCatalogMessages in en and es", () => {
    const err = new CatalogError(
      "El ajuste de stock no es válido: el stock resultante sería negativo o menor a lo reservado",
      "STOCK_ADJUSTMENT_INVALID",
    );
    expect(err.code).toBe("STOCK_ADJUSTMENT_INVALID");
    if (err.code) {
      expect(adminCatalogMessages.es.actions[err.code]).toContain("negativo");
      expect(adminCatalogMessages.en.actions[err.code]).toContain("negative");
    }
  });

  it("handles backwards-compatible constructor without code", () => {
    const err = new CatalogError("Legacy error");
    expect(err.code).toBeUndefined();
    expect(err.message).toBe("Legacy error");
  });
});

describe("validateImageFileCode", () => {
  it("returns EMPTY_FILE for empty file", () => {
    expect(validateImageFileCode({ type: "image/png", size: 0 })).toBe("EMPTY_FILE");
  });

  it("returns UNSUPPORTED_TYPE for non-image or unsupported mime", () => {
    expect(validateImageFileCode({ type: "application/pdf", size: 100 })).toBe(
      "UNSUPPORTED_TYPE",
    );
    expect(validateImageFileCode({ type: "image/gif", size: 100 })).toBe(
      "UNSUPPORTED_TYPE",
    );
  });

  it("returns SIZE_EXCEEDED when file exceeds 5MB", () => {
    expect(
      validateImageFileCode({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 }),
    ).toBe("SIZE_EXCEEDED");
  });

  it("returns null for valid image file", () => {
    expect(validateImageFileCode({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateImageFileCode({ type: "image/png", size: 1024 })).toBeNull();
    expect(validateImageFileCode({ type: "image/webp", size: 1024 })).toBeNull();
  });
});

describe("MoneyInputError with error codes", () => {
  it("throws MoneyInputError with EMPTY code", () => {
    try {
      parseAudToCents("");
      expect.fail("Should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(MoneyInputError);
      expect((e as MoneyInputError).code).toBe("EMPTY");
      expect(adminShippingMessages.es.actions.moneyEmpty).toBeDefined();
      expect(adminShippingMessages.en.actions.moneyEmpty).toBeDefined();
    }
  });

  it("throws MoneyInputError with INVALID_FORMAT for negative or invalid text", () => {
    try {
      parseAudToCents("-5");
      expect.fail("Should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(MoneyInputError);
      expect((e as MoneyInputError).code).toBe("INVALID_FORMAT");
    }

    try {
      parseAudToCents("invalid-amount");
      expect.fail("Should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(MoneyInputError);
      expect((e as MoneyInputError).code).toBe("INVALID_FORMAT");
    }
  });
});
