import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  isDbConfigured: false,
}));

import { getActiveProductCards } from "../src/lib/catalog";

describe("catalog helper", () => {
  it("returns empty array if database is not configured", async () => {
    const result = await getActiveProductCards();
    expect(result).toEqual([]);

    const withLimit = await getActiveProductCards({ limit: 8 });
    expect(withLimit).toEqual([]);
  });
});
