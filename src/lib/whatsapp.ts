/**
 * Normaliza un número móvil (AU o internacional E.164) eliminando espacios,
 * guiones, puntos y paréntesis. Retorna null si no es válido.
 */
export function normalizeMobile(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "");
  if (/^04\d{8}$/.test(cleaned)) {
    return `+61${cleaned.slice(1)}`;
  }
  if (/^614\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * Helper para generar enlaces directos de WhatsApp (wa.me).
 */
export function buildWhatsAppLink(number: string, text?: string): string {
  const digits = number.replace(/\D/g, "");
  if (!digits) {
    throw new Error("Numero de WhatsApp invalido");
  }

  const baseUrl = `https://wa.me/${digits}`;
  if (!text || text.trim() === "") {
    return baseUrl;
  }

  return `${baseUrl}?text=${encodeURIComponent(text)}`;
}
