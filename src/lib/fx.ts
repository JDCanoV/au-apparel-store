import { z } from "zod";

export interface FxRates {
  USD: number;
  COP: number;
}

export const FxApiResponseSchema = z.object({
  result: z.literal("success"),
  rates: z.object({
    USD: z.number().positive(),
    COP: z.number().positive(),
  }),
});

/**
 * Converts AUD cents (integer) to the target currency based on exchange rate.
 * Pure function.
 */
export function convertAudCents(cents: number, rate: number): number {
  return (cents / 100) * rate;
}

/**
 * Formats a reference price in USD (en-US, 2 decimals) and COP (es-CO, 0 decimals).
 * Example: "≈ US$39.90 · COP 165.000"
 * Pure function.
 */
export function formatReference(cents: number, rates: FxRates): string {
  const usdAmount = convertAudCents(cents, rates.USD);
  const copAmount = convertAudCents(cents, rates.COP);

  const usdFormatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(usdAmount);

  const copFormatted = new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 0,
  }).format(copAmount);

  return `≈ US$${usdFormatted} · COP ${copFormatted}`;
}

const FX_API_URL = "https://open.er-api.com/v6/latest/AUD";

/**
 * Fetches current exchange rates from open.er-api.com cached for 12 hours (43200s).
 * Validates with zod. Returns null on any network, timeout, or validation error.
 */
export async function getFxRates(): Promise<FxRates | null> {
  try {
    const res = await fetch(FX_API_URL, {
      next: { revalidate: 43200 },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      console.warn(`[getFxRates] HTTP error fetching exchange rates: ${res.status}`);
      return null;
    }

    const data = await res.json();
    const parsed = FxApiResponseSchema.safeParse(data);

    if (!parsed.success) {
      console.warn("[getFxRates] Invalid FX API response structure:", parsed.error);
      return null;
    }

    return {
      USD: parsed.data.rates.USD,
      COP: parsed.data.rates.COP,
    };
  } catch (error) {
    console.warn("[getFxRates] Failed to fetch exchange rates:", error);
    return null;
  }
}
