/**
 * Helpers for catalog forms in the admin panel.
 * Handles conversion between price input strings (e.g. "12.50") and integer cents (e.g. 1250)
 * without using floating-point operations.
 */

const PRICE_REGEX = /^\d+(\.\d{1,2})?$/;

/**
 * Parses a decimal string (in dollars, e.g. "12.50", "12", "0.5") into integer cents.
 * Returns null if the string is invalid or does not match the regex.
 */
export function parsePriceToCents(value: string): number | null {
  const trimmed = value.trim();
  if (!PRICE_REGEX.test(trimmed)) {
    return null;
  }

  const [dollars, decimal = ""] = trimmed.split(".");
  const cents = decimal.padEnd(2, "0");

  return Number(dollars) * 100 + Number(cents);
}

/**
 * Formats integer cents into a standard decimal string (e.g. 1250 -> "12.50")
 * suitable for form inputs. Returns "" if input is null or undefined.
 */
export function centsToPriceInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return "";
  }

  const absCents = Math.abs(Math.trunc(cents));
  const dollars = Math.floor(absCents / 100);
  const remainder = absCents % 100;

  const sign = cents < 0 ? "-" : "";
  return `${sign}${dollars}.${remainder.toString().padStart(2, "0")}`;
}
