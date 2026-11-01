import { describe, expect, it } from "vitest";

import { isAdminUser } from "../src/lib/auth/admin";

describe("isAdminUser", () => {
  it("devuelve true si app_metadata.role es 'admin'", () => {
    const user = {
      id: "u-1",
      app_metadata: { role: "admin" },
      user_metadata: {},
    } as any;
    expect(isAdminUser(user)).toBe(true);
  });

  it("devuelve false si role está en user_metadata y no en app_metadata", () => {
    const user = {
      id: "u-2",
      app_metadata: {},
      user_metadata: { role: "admin" },
    } as any;
    expect(isAdminUser(user)).toBe(false);
  });

  it("devuelve false si app_metadata no tiene role", () => {
    const user = {
      id: "u-3",
      app_metadata: {},
      user_metadata: {},
    } as any;
    expect(isAdminUser(user)).toBe(false);
  });

  it("devuelve false si role en app_metadata es diferente de 'admin'", () => {
    const user = {
      id: "u-4",
      app_metadata: { role: "customer" },
      user_metadata: {},
    } as any;
    expect(isAdminUser(user)).toBe(false);
  });

  it("devuelve false si user es null", () => {
    expect(isAdminUser(null)).toBe(false);
  });

  it("devuelve false si user es undefined", () => {
    expect(isAdminUser(undefined)).toBe(false);
  });
});
