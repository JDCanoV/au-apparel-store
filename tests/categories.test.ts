import { describe, expect, it } from "vitest";

import { categoryDisplayName } from "../src/lib/admin-categories";

describe("categoryDisplayName", () => {
  it("uses the trimmed Spanish name in es", () => {
    expect(categoryDisplayName({ name: "Pants", name_es: "  Pantalones " }, "es")).toBe("Pantalones");
  });

  it("falls back to the English name when name_es is missing or blank", () => {
    expect(categoryDisplayName({ name: "Pants", name_es: null }, "es")).toBe("Pants");
    expect(categoryDisplayName({ name: "Pants", name_es: "   " }, "es")).toBe("Pants");
  });

  it("uses the English name in en", () => {
    expect(categoryDisplayName({ name: "Pants", name_es: "Pantalones" }, "en")).toBe("Pants");
  });
});
