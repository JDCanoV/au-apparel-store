import { describe, expect, it } from "vitest";

import {
  buildVariantBaseSku,
  generateVariantSku,
} from "../src/lib/admin-catalog";

describe("variant SKU generation", () => {
  describe("buildVariantBaseSku", () => {
    it("converts slug to uppercase, strips hyphens and caps prefix at 20 chars", () => {
      expect(buildVariantBaseSku("falda-test", "S")).toBe("FALDATEST-S");
      expect(buildVariantBaseSku("linen-summer-dress", "M")).toBe("LINENSUMMERDRESS-M");
      const longSlug = "this-is-a-very-long-product-slug-that-exceeds-twenty";
      expect(buildVariantBaseSku(longSlug, "XL")).toBe("THISISAVERYLONGPRODU-XL");
    });

    it("falls back to PROD and VAR if empty or only symbols", () => {
      expect(buildVariantBaseSku("---", "")).toBe("PROD-VAR");
      expect(buildVariantBaseSku("test", "---")).toBe("TEST-VAR");
    });
  });

  describe("generateVariantSku", () => {
    it("generates base SKU when no collision exists in db or batch", async () => {
      const mockTx = {
        select: () => ({
          from: () => ({
            where: async () => [],
          }),
        }),
      } as any;

      const sku = await generateVariantSku(mockTx, {
        productSlug: "falda-test",
        title: "S",
      });
      expect(sku).toBe("FALDATEST-S");
    });

    it("resolves collisions in db and respects usedSkus batch", async () => {
      const mockTx = {
        select: () => ({
          from: () => ({
            where: async () => [
              { sku: "FALDATEST-S" },
              { sku: "FALDATEST-S-2" },
            ],
          }),
        }),
      } as any;

      const batch = new Set<string>(["FALDATEST-S-3"]);
      const sku = await generateVariantSku(mockTx, {
        productSlug: "falda-test",
        title: "S",
        usedSkus: batch,
      });

      expect(sku).toBe("FALDATEST-S-4");
      expect(batch.has("FALDATEST-S-4")).toBe(true);
    });
  });
});
