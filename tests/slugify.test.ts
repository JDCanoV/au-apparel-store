import { describe, expect, it } from "vitest";
import { slugify } from "../src/lib/admin-catalog";

describe("slugify", () => {
  it("converts accented characters and spaces to lowercase hyphenated slug", () => {
    expect(slugify("Remera Básica Negra")).toBe("remera-basica-negra");
  });

  it("collapses repeated spaces and symbols into single hyphens", () => {
    expect(slugify("Remera   Básica --- Negra!!!")).toBe("remera-basica-negra");
    expect(slugify("Camiseta  $$  Verde  ///  XL")).toBe("camiseta-verde-xl");
  });

  it("trims leading and trailing hyphens and whitespace", () => {
    expect(slugify("---Remera Básica Negra---")).toBe("remera-basica-negra");
    expect(slugify("   -- Pantalón Cargo --   ")).toBe("pantalon-cargo");
  });

  it("handles numbers and special characters like percentage", () => {
    expect(slugify("Camiseta 100% Algodón")).toBe("camiseta-100-algodon");
  });

  it("returns empty string when given string without alphanumeric characters", () => {
    expect(slugify("   --- !!! $$$ ---   ")).toBe("");
  });
});
