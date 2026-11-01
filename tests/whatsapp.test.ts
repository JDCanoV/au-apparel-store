import { describe, expect, it } from "vitest";

import { buildWhatsAppLink } from "../src/lib/whatsapp";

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
