import { describe, expect, it } from "vitest";

import { isAdminRouteActive } from "../src/lib/admin-nav";
import { getPendingOrdersCount } from "../src/lib/admin-orders";

describe("isAdminRouteActive", () => {
  it("only matches /admin when pathname is exactly /admin or /admin/", () => {
    expect(isAdminRouteActive("/admin", "/admin")).toBe(true);
    expect(isAdminRouteActive("/admin/", "/admin")).toBe(true);
    expect(isAdminRouteActive("/admin/orders", "/admin")).toBe(false);
    expect(isAdminRouteActive("/admin/products", "/admin")).toBe(false);
    expect(isAdminRouteActive("/admin/categories", "/admin")).toBe(false);
    expect(isAdminRouteActive("/admin/shipping", "/admin")).toBe(false);
  });

  it("matches /admin/orders and subroutes like /admin/orders/:id", () => {
    expect(isAdminRouteActive("/admin/orders", "/admin/orders")).toBe(true);
    expect(isAdminRouteActive("/admin/orders/", "/admin/orders")).toBe(true);
    expect(isAdminRouteActive("/admin/orders/abc-uuid", "/admin/orders")).toBe(true);
    expect(isAdminRouteActive("/admin/orders-archived", "/admin/orders")).toBe(false);
    expect(isAdminRouteActive("/admin/products", "/admin/orders")).toBe(false);
  });

  it("matches /admin/products and subroutes like /admin/products/:id", () => {
    expect(isAdminRouteActive("/admin/products", "/admin/products")).toBe(true);
    expect(isAdminRouteActive("/admin/products/", "/admin/products")).toBe(true);
    expect(isAdminRouteActive("/admin/products/123", "/admin/products")).toBe(true);
    expect(isAdminRouteActive("/admin/products/new", "/admin/products")).toBe(true);
    expect(isAdminRouteActive("/admin/categories", "/admin/products")).toBe(false);
  });

  it("matches /admin/categories and subroutes", () => {
    expect(isAdminRouteActive("/admin/categories", "/admin/categories")).toBe(true);
    expect(isAdminRouteActive("/admin/categories/", "/admin/categories")).toBe(true);
    expect(isAdminRouteActive("/admin/categories/shirts", "/admin/categories")).toBe(true);
    expect(isAdminRouteActive("/admin/shipping", "/admin/categories")).toBe(false);
  });

  it("matches /admin/shipping and subroutes like /admin/shipping/:id", () => {
    expect(isAdminRouteActive("/admin/shipping", "/admin/shipping")).toBe(true);
    expect(isAdminRouteActive("/admin/shipping/", "/admin/shipping")).toBe(true);
    expect(isAdminRouteActive("/admin/shipping/zone-1", "/admin/shipping")).toBe(true);
    expect(isAdminRouteActive("/admin/orders", "/admin/shipping")).toBe(false);
  });
});

describe("getPendingOrdersCount", () => {
  it("returns count from database query", async () => {
    const fakeDb = {
      select: () => ({
        from: () => ({
          where: () => Promise.resolve([{ count: 4 }]),
        }),
      }),
    } as any;

    const count = await getPendingOrdersCount(fakeDb);
    expect(count).toBe(4);
  });

  it("returns 0 if empty or on error", async () => {
    const emptyDb = {
      select: () => ({
        from: () => ({
          where: () => Promise.resolve([]),
        }),
      }),
    } as any;
    expect(await getPendingOrdersCount(emptyDb)).toBe(0);

    const errorDb = {
      select: () => ({
        from: () => ({
          where: () => Promise.reject(new Error("DB error")),
        }),
      }),
    } as any;
    expect(await getPendingOrdersCount(errorDb)).toBe(0);
  });
});
