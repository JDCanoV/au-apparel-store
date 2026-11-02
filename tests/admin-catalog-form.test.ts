import { describe, expect, it } from "vitest";

import { centsToPriceInput, parsePriceToCents } from "../src/lib/admin-catalog-form";

describe("admin-catalog-form", () => {
  describe("parsePriceToCents", () => {
    it("parses valid price strings with two decimal places", () => {
      expect(parsePriceToCents("12.50")).toBe(1250);
      expect(parsePriceToCents("0.99")).toBe(99);
      expect(parsePriceToCents("100.00")).toBe(10000);
      expect(parsePriceToCents("0.05")).toBe(5);
    });

    it("parses valid price strings with one decimal place", () => {
      expect(parsePriceToCents("12.5")).toBe(1250);
      expect(parsePriceToCents("0.1")).toBe(10);
    });

    it("parses valid price strings with no decimal places", () => {
      expect(parsePriceToCents("12")).toBe(1200);
      expect(parsePriceToCents("0")).toBe(0);
      expect(parsePriceToCents("150")).toBe(15000);
    });

    it("handles whitespace around valid inputs", () => {
      expect(parsePriceToCents("  29.90  ")).toBe(2990);
    });

    it("returns null for invalid strings", () => {
      expect(parsePriceToCents("")).toBeNull();
      expect(parsePriceToCents("abc")).toBeNull();
      expect(parsePriceToCents("-12.50")).toBeNull();
      expect(parsePriceToCents("12.345")).toBeNull();
      expect(parsePriceToCents("12,50")).toBeNull();
      expect(parsePriceToCents(".50")).toBeNull();
      expect(parsePriceToCents("12.")).toBeNull();
    });
  });

  describe("centsToPriceInput", () => {
    it("formats cents to decimal string", () => {
      expect(centsToPriceInput(1250)).toBe("12.50");
      expect(centsToPriceInput(2990)).toBe("29.90");
      expect(centsToPriceInput(0)).toBe("0.00");
      expect(centsToPriceInput(5)).toBe("0.05");
      expect(centsToPriceInput(50)).toBe("0.50");
      expect(centsToPriceInput(100)).toBe("1.00");
    });

    it("returns empty string for null or undefined", () => {
      expect(centsToPriceInput(null)).toBe("");
      expect(centsToPriceInput(undefined)).toBe("");
      expect(centsToPriceInput(Number.NaN)).toBe("");
    });
  });
});
