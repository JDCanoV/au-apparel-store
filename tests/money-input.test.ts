import { describe, expect, it } from "vitest";

import {
  formatCentsToAudInput,
  parseAudToCents,
} from "../src/lib/money-input";

describe("parseAudToCents", () => {
  it("convierte enteros en centavos", () => {
    expect(parseAudToCents("12")).toBe(1200);
  });

  it("convierte un decimal en centavos", () => {
    expect(parseAudToCents("12.5")).toBe(1250);
  });

  it("convierte dos decimales en centavos", () => {
    expect(parseAudToCents("12.50")).toBe(1250);
  });

  it("soporta cero", () => {
    expect(parseAudToCents("0")).toBe(0);
    expect(parseAudToCents("0.0")).toBe(0);
    expect(parseAudToCents("0.00")).toBe(0);
  });

  it("rechaza montos negativos", () => {
    expect(() => parseAudToCents("-1")).toThrow();
    expect(() => parseAudToCents("-12.50")).toThrow();
  });

  it("rechaza más de dos decimales", () => {
    expect(() => parseAudToCents("1.234")).toThrow();
    expect(() => parseAudToCents("0.001")).toThrow();
  });

  it("rechaza texto no numérico", () => {
    expect(() => parseAudToCents("abc")).toThrow();
    expect(() => parseAudToCents("$12.50")).toThrow();
  });

  it("rechaza cadena vacía o solo espacios", () => {
    expect(() => parseAudToCents("")).toThrow();
    expect(() => parseAudToCents("   ")).toThrow();
  });
});

describe("formatCentsToAudInput", () => {
  it("formatea centavos a formato de input en dólares", () => {
    expect(formatCentsToAudInput(1250)).toBe("12.50");
    expect(formatCentsToAudInput(995)).toBe("9.95");
    expect(formatCentsToAudInput(0)).toBe("0.00");
    expect(formatCentsToAudInput(15000)).toBe("150.00");
  });

  it("devuelve cadena vacía ante null o undefined", () => {
    expect(formatCentsToAudInput(null)).toBe("");
    expect(formatCentsToAudInput(undefined)).toBe("");
  });
});
