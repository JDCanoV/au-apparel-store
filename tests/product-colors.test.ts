import { describe, expect, it } from "vitest";

import {
  buildColorVariantTitle,
  normalizeHex,
} from "../src/lib/product-colors";

describe("normalizeHex", () => {
  it("normaliza códigos de 3 dígitos con y sin numeral", () => {
    expect(normalizeHex("#abc")).toBe("#AABBCC");
    expect(normalizeHex("abc")).toBe("#AABBCC");
    expect(normalizeHex("#ABC")).toBe("#AABBCC");
    expect(normalizeHex("ABC")).toBe("#AABBCC");
    expect(normalizeHex("#123")).toBe("#112233");
    expect(normalizeHex("123")).toBe("#112233");
  });

  it("normaliza códigos de 6 dígitos con y sin numeral a mayúsculas", () => {
    expect(normalizeHex("#aabbcc")).toBe("#AABBCC");
    expect(normalizeHex("aabbcc")).toBe("#AABBCC");
    expect(normalizeHex("#AABBCC")).toBe("#AABBCC");
    expect(normalizeHex("AABBCC")).toBe("#AABBCC");
    expect(normalizeHex("#ff00aa")).toBe("#FF00AA");
    expect(normalizeHex("#123456")).toBe("#123456");
    expect(normalizeHex("123456")).toBe("#123456");
  });

  it("ignora espacios en blanco al inicio y al final", () => {
    expect(normalizeHex("  #abc  ")).toBe("#AABBCC");
    expect(normalizeHex("  123456  ")).toBe("#123456");
  });

  it("devuelve null para longitudes no válidas", () => {
    expect(normalizeHex("#a")).toBeNull();
    expect(normalizeHex("#ab")).toBeNull();
    expect(normalizeHex("#abcd")).toBeNull();
    expect(normalizeHex("#abcde")).toBeNull();
    expect(normalizeHex("#1234567")).toBeNull();
    expect(normalizeHex("12345678")).toBeNull();
  });

  it("devuelve null para caracteres no hexadecimales", () => {
    expect(normalizeHex("#xyz")).toBeNull();
    expect(normalizeHex("ggg")).toBeNull();
    expect(normalizeHex("#12345g")).toBeNull();
    expect(normalizeHex("hello!")).toBeNull();
  });

  it("devuelve null para entradas vacías, numerales solitarios o tipos no string", () => {
    expect(normalizeHex("")).toBeNull();
    expect(normalizeHex("   ")).toBeNull();
    expect(normalizeHex("#")).toBeNull();
    expect(normalizeHex("##")).toBeNull();
    expect(normalizeHex(null)).toBeNull();
    expect(normalizeHex(undefined)).toBeNull();
    expect(normalizeHex(123 as unknown as string)).toBeNull();
  });
});

describe("buildColorVariantTitle", () => {
  it("construye el formato 'Color / Talla' canónico", () => {
    expect(buildColorVariantTitle("Negro", "M")).toBe("Negro / M");
    expect(buildColorVariantTitle("Arena", "XL")).toBe("Arena / XL");
    expect(buildColorVariantTitle("Vino", "Talla única")).toBe("Vino / Talla única");
  });
});
