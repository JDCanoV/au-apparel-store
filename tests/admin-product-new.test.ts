import { describe, expect, it } from "vitest";

import {
  buildCandidateSku,
  generateBaseSkuPrefix,
  normalizeSize,
} from "../src/lib/admin-product-new";

describe("admin-product-new pure helpers", () => {
  describe("normalizeSize", () => {
    it("normalizes simple size codes", () => {
      expect(normalizeSize("S")).toBe("S");
      expect(normalizeSize("m")).toBe("M");
      expect(normalizeSize("  XL  ")).toBe("XL");
    });

    it("normalizes multi-word and accented sizes", () => {
      expect(normalizeSize("Talla única")).toBe("TALLA-UNICA");
      expect(normalizeSize("Única")).toBe("UNICA");
      expect(normalizeSize("Pequeño")).toBe("PEQUENO");
    });

    it("normalizes numeric sizes", () => {
      expect(normalizeSize("38")).toBe("38");
      expect(normalizeSize("10 / 12")).toBe("10-12");
    });

    it("falls back to SIZE if empty or only symbols", () => {
      expect(normalizeSize("")).toBe("SIZE");
      expect(normalizeSize("---")).toBe("SIZE");
    });
  });

  describe("generateBaseSkuPrefix", () => {
    it("converts slug to uppercase and strips hyphens", () => {
      expect(generateBaseSkuPrefix("falda-test")).toBe("FALDATEST");
      expect(generateBaseSkuPrefix("linen-summer-dress")).toBe("LINENSUMMERDRESS");
    });

    it("caps prefix length at 20 characters", () => {
      const longSlug = "this-is-a-very-long-product-slug-that-exceeds-twenty";
      const prefix = generateBaseSkuPrefix(longSlug);
      expect(prefix.length).toBe(20);
      expect(prefix).toBe("THISISAVERYLONGPRODU");
    });
  });

  describe("buildCandidateSku", () => {
    it("builds prefix-size format", () => {
      expect(buildCandidateSku("falda-test", "S")).toBe("FALDATEST-S");
      expect(buildCandidateSku("falda-test", "M")).toBe("FALDATEST-M");
      expect(buildCandidateSku("falda-test", "Talla única")).toBe("FALDATEST-TALLA-UNICA");
    });
  });
});
