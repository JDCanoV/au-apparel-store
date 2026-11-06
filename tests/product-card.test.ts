import { describe, expect, it } from "vitest";

import {
  getProductCardPrice,
  isProductNew,
  isProductSoldOut,
} from "../src/lib/product-card";
import { shopMessages } from "../src/lib/i18n/messages/shop";

const v = (priceCents: number, extra: Partial<Parameters<typeof isProductSoldOut>[0][number]> = {}) => ({
  priceCents,
  compareAtCents: null,
  stockAvailable: 5,
  trackInventory: true,
  allowBackorder: false,
  ...extra,
});

describe("ProductCard helpers", () => {
  it("is sold out only when every tracked variant has no stock", () => {
    expect(isProductSoldOut([v(100, { stockAvailable: 0 }), v(100, { stockAvailable: 0 })])).toBe(true);
    expect(isProductSoldOut([v(100, { stockAvailable: 0 }), v(100)])).toBe(false);
    expect(isProductSoldOut([v(100, { stockAvailable: 0, allowBackorder: true })])).toBe(false);
    expect(isProductSoldOut([])).toBe(false);
  });

  it("is new within 30 days of publishing", () => {
    const now = Date.UTC(2026, 10, 6);
    expect(isProductNew(new Date(now - 29 * 86_400_000), now)).toBe(true);
    expect(isProductNew(new Date(now - 31 * 86_400_000), now)).toBe(false);
    expect(isProductNew(null, now)).toBe(false);
  });

  it("shows 'From' with the minimum price when prices differ", () => {
    const res = getProductCardPrice([v(4995), v(2995)], shopMessages.en);
    expect(res.minPrice).toBe(2995);
    expect(res.priceLabel).toBe("From $29.95");
  });

  it("strikes through compare-at of the cheapest variant only when higher", () => {
    expect(getProductCardPrice([v(4995, { compareAtCents: 6995 })], shopMessages.en).compareAtPrice).toBe(6995);
    expect(getProductCardPrice([v(4995, { compareAtCents: 4995 })], shopMessages.en).compareAtPrice).toBeNull();
  });
});
