import { describe, expect, it } from "vitest";

import {
  CategoryError,
  categoryDisplayName,
  slugify,
} from "../src/lib/admin-categories";

describe("categoryDisplayName", () => {
  it("returns name_es when locale is es and name_es is populated", () => {
    const category = { name: "Tops", name_es: "Partes de Arriba" };
    expect(categoryDisplayName(category, "es")).toBe("Partes de Arriba");
  });

  it("trims name_es when returning Spanish name", () => {
    const category = { name: "Bottoms", name_es: "  Pantalones y Shorts  " };
    expect(categoryDisplayName(category, "es")).toBe("Pantalones y Shorts");
  });

  it("falls back to name when locale is es but name_es is null", () => {
    const category = { name: "Accessories", name_es: null };
    expect(categoryDisplayName(category, "es")).toBe("Accessories");
  });

  it("falls back to name when locale is es but name_es is undefined", () => {
    const category = { name: "Shoes" };
    expect(categoryDisplayName(category, "es")).toBe("Shoes");
  });

  it("falls back to name when locale is es but name_es is empty or whitespace", () => {
    expect(categoryDisplayName({ name: "Hoodies", name_es: "" }, "es")).toBe("Hoodies");
    expect(categoryDisplayName({ name: "Hoodies", name_es: "   " }, "es")).toBe("Hoodies");
  });

  it("returns name when locale is en even if name_es is populated", () => {
    const category = { name: "Tops", name_es: "Partes de Arriba" };
    expect(categoryDisplayName(category, "en")).toBe("Tops");
  });

  it("returns name when locale is omitted or undefined", () => {
    const category = { name: "Tops", name_es: "Partes de Arriba" };
    expect(categoryDisplayName(category)).toBe("Tops");
    expect(categoryDisplayName(category, undefined)).toBe("Tops");
  });

  it("supports nameEs camelCase property when name_es is not set", () => {
    const category = { name: "Jackets", nameEs: "Camperas" };
    expect(categoryDisplayName(category, "es")).toBe("Camperas");
  });
});

describe("admin-categories utilities", () => {
  it("re-exports slugify which behaves correctly", () => {
    expect(slugify("Pantalón Corto & Jean")).toBe("pantalon-corto-jean");
  });

  it("instantiates CategoryError with appropriate code and properties", () => {
    const cause = new Error("DB error");
    const err = new CategoryError("Categoría no encontrada", "CATEGORY_NOT_FOUND", { cause });
    expect(err.name).toBe("CategoryError");
    expect(err.code).toBe("CATEGORY_NOT_FOUND");
    expect(err.message).toBe("Categoría no encontrada");
    expect(err.cause).toBe(cause);
  });
});
