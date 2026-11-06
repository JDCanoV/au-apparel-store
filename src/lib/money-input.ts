export type MoneyInputErrorCode =
  | "EMPTY"
  | "INVALID_FORMAT"
  | "TOO_LARGE";

export class MoneyInputError extends Error {
  readonly code: MoneyInputErrorCode;

  constructor(message: string, code: MoneyInputErrorCode) {
    super(message);
    this.name = "MoneyInputError";
    this.code = code;
  }
}

/**
 * Parsea un monto en dólares (AUD) representado como string a centavos enteros (integer).
 * Sin usar floats para evitar problemas de precisión de punto flotante.
 *
 * Ejemplos:
 * "12" -> 1200
 * "12.5" -> 1250
 * "12.50" -> 1250
 * "0" -> 0
 * "-1" -> Error
 * "1.234" -> Error
 * "abc" -> Error
 * "" -> Error
 */
export function parseAudToCents(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new MoneyInputError("El monto no puede estar vacío", "EMPTY");
  }

  // Rechazar negativos, caracteres no numéricos y más de 2 decimales
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new MoneyInputError(
      "Monto inválido: debe ser un número no negativo con hasta 2 decimales",
      "INVALID_FORMAT",
    );
  }

  const parts = trimmed.split(".");
  const wholePart = parseInt(parts[0], 10);
  let cents = wholePart * 100;

  if (parts.length === 2) {
    const decimalStr = parts[1].padEnd(2, "0");
    const decimalPart = parseInt(decimalStr, 10);
    cents += decimalPart;
  }

  if (cents > Number.MAX_SAFE_INTEGER) {
    throw new MoneyInputError("El monto es demasiado grande", "TOO_LARGE");
  }

  return cents;
}

/**
 * Convierte un monto en centavos enteros a una cadena en dólares con dos decimales para inputs.
 * Ej: 1250 -> "12.50", 0 -> "0.00", null -> ""
 */
export function formatCentsToAudInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) {
    return "";
  }
  const safeCents = Math.max(0, cents);
  const whole = Math.floor(safeCents / 100);
  const remainder = safeCents % 100;
  return `${whole}.${String(remainder).padStart(2, "0")}`;
}
