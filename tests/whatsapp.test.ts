import { describe, expect, it } from "vitest";

import { buildWhatsAppLink, normalizeMobile } from "../src/lib/whatsapp";

describe("normalizeMobile", () => {
  it("normaliza móvil australiano 04 con espacios, guiones, puntos y paréntesis", () => {
    expect(normalizeMobile("0412 345 678")).toBe("+61412345678");
    expect(normalizeMobile("0412-345-678")).toBe("+61412345678");
    expect(normalizeMobile("(04) 1234.5678")).toBe("+61412345678");
  });

  it("normaliza móvil australiano 04 sin separadores", () => {
    expect(normalizeMobile("0412345678")).toBe("+61412345678");
  });

  it("normaliza prefijo 614 sin signo + y conserva +61", () => {
    expect(normalizeMobile("61412345678")).toBe("+61412345678");
    expect(normalizeMobile("+61 412 345 678")).toBe("+61412345678");
    expect(normalizeMobile("+61412345678")).toBe("+61412345678");
  });

  it("conserva números internacionales válidos como +57 colombiano", () => {
    expect(normalizeMobile("+57 300 123 4567")).toBe("+573001234567");
    expect(normalizeMobile("+573001234567")).toBe("+573001234567");
  });

  it("retorna null para basura, vacíos o formatos de teléfono fijo inválidos", () => {
    expect(normalizeMobile("")).toBeNull();
    expect(normalizeMobile("   ")).toBeNull();
    expect(normalizeMobile("abc123")).toBeNull();
    expect(normalizeMobile("0291234567")).toBeNull();
    expect(normalizeMobile("12345678")).toBeNull();
    expect(normalizeMobile("041234567")).toBeNull();
    expect(normalizeMobile("04123456789")).toBeNull();
    expect(normalizeMobile("+012345678")).toBeNull();
    expect(normalizeMobile("+123456")).toBeNull();
  });
});

describe("buildWhatsAppLink", () => {
  it("genera link con numero en formato internacional", () => {
    const link = buildWhatsAppLink("+61400000000", "Hola mundo");
    expect(link).toBe("https://wa.me/61400000000?text=Hola%20mundo");
  });

  it("limpia espacios, guiones y caracteres no numericos del telefono", () => {
    const link = buildWhatsAppLink("+61 412-345-678", "Comprobante");
    expect(link).toBe("https://wa.me/61412345678?text=Comprobante");
  });

  it("funciona con numero sin signo mas (+)", () => {
    const link = buildWhatsAppLink("61412345678", "Test");
    expect(link).toBe("https://wa.me/61412345678?text=Test");
  });

  it("codifica correctamente caracteres especiales y simbolos monetarios", () => {
    const text = "Pago pedido AU-001000: $139.95 AUD & comprobante";
    const link = buildWhatsAppLink("+61400000000", text);
    expect(link).toBe(
      `https://wa.me/61400000000?text=${encodeURIComponent(text)}`,
    );
  });

  it("genera link sin parametro text si el texto es vacio o no se proporciona", () => {
    expect(buildWhatsAppLink("+61400000000")).toBe("https://wa.me/61400000000");
    expect(buildWhatsAppLink("+61400000000", "")).toBe("https://wa.me/61400000000");
  });

  it("lanza un error si el numero no contiene digitos", () => {
    expect(() => buildWhatsAppLink("")).toThrow("Numero de WhatsApp invalido");
    expect(() => buildWhatsAppLink("++--")).toThrow("Numero de WhatsApp invalido");
  });
});
