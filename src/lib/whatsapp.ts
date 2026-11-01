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
