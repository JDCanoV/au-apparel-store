import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  convertAudCents,
  formatReference,
  getFxRates,
  type FxRates,
} from "../src/lib/fx";

describe("convertAudCents", () => {
  it("converts AUD cents to target currency based on exchange rate", () => {
    // 6000 AUD cents = 60 AUD. Rate: 0.665 USD per AUD -> 39.9 USD
    expect(convertAudCents(6000, 0.665)).toBeCloseTo(39.9);
  });

  it("converts AUD cents to COP based on exchange rate", () => {
    // 6000 AUD cents = 60 AUD. Rate: 2750 COP per AUD -> 165000 COP
    expect(convertAudCents(6000, 2750)).toBe(165000);
  });

  it("handles zero cents correctly", () => {
    expect(convertAudCents(0, 0.65)).toBe(0);
  });
});

describe("formatReference", () => {
  it("formats reference price string with US$ (2 decimals) and COP (0 decimals)", () => {
    const rates: FxRates = {
      USD: 0.665,
      COP: 2750,
    };
    // 6000 cents = $60 AUD -> 39.90 USD and 165000 COP
    const formatted = formatReference(6000, rates);
    expect(formatted).toBe("≈ US$39.90 · COP 165.000");
  });

  it("rounds USD to 2 decimal places", () => {
    const rates: FxRates = {
      USD: 0.66666,
      COP: 2750,
    };
    // 100 cents = $1 AUD -> 0.66666 USD -> rounded to US$0.67
    const formatted = formatReference(100, rates);
    expect(formatted).toContain("US$0.67");
  });

  it("rounds COP to 0 decimal places with es-CO thousand separator", () => {
    const rates: FxRates = {
      USD: 0.65,
      COP: 2750.6,
    };
    // 100 cents = $1 AUD -> 2750.6 COP -> rounded to 2.751
    const formatted = formatReference(100, rates);
    expect(formatted).toContain("COP 2.751");
  });
});

describe("getFxRates & zod validation", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns FX rates on valid API response", async () => {
    const mockApiResponse = {
      result: "success",
      provider: "https://open.er-api.com",
      rates: {
        AUD: 1,
        USD: 0.665,
        COP: 2750,
        EUR: 0.61,
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockApiResponse,
      }),
    );

    const rates = await getFxRates();
    expect(rates).toEqual({
      USD: 0.665,
      COP: 2750,
    });
  });

  it("returns null when API response has result 'error'", async () => {
    const mockApiResponse = {
      result: "error",
      "error-type": "unsupported-code",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockApiResponse,
      }),
    );

    const rates = await getFxRates();
    expect(rates).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it("returns null when API response lacks COP in rates", async () => {
    const mockApiResponse = {
      result: "success",
      rates: {
        USD: 0.665,
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockApiResponse,
      }),
    );

    const rates = await getFxRates();
    expect(rates).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it("returns null when rates are not positive numbers", async () => {
    const mockApiResponse = {
      result: "success",
      rates: {
        USD: -0.665,
        COP: 2750,
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockApiResponse,
      }),
    );

    const rates = await getFxRates();
    expect(rates).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it("returns null on network failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network connection error")),
    );

    const rates = await getFxRates();
    expect(rates).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it("returns null when HTTP status is not ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }),
    );

    const rates = await getFxRates();
    expect(rates).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });
});
