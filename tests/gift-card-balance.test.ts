import { describe, expect, it } from "vitest";

import {
  buildGiftCardBalanceResult,
  formatGiftCardExpiryDate,
} from "../src/lib/gift-card-balance";
import type { GiftCard } from "../src/lib/db/schema";

function mockGiftCard(overrides?: Partial<GiftCard>): GiftCard {
  return {
    id: "99999999-9999-9999-9999-999999999999",
    code: "ABCD-EFGH-JKLM-NPQR",
    initial_cents: 5000,
    balance_cents: 5000,
    reserved_cents: 0,
    currency: "AUD",
    status: "active",
    issued_at: new Date("2026-01-01T00:00:00Z"),
    expires_at: new Date("2029-01-01T00:00:00Z"),
    recipient_name: "John Doe",
    recipient_contact: "john@example.com",
    note: "Secret note",
    issued_by: null,
    voided_at: null,
    created_at: new Date("2026-01-01T00:00:00Z"),
    updated_at: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

describe("gift card balance pure domain logic", () => {
  it("returns not_found when card is null or undefined", () => {
    const res1 = buildGiftCardBalanceResult(null);
    expect(res1.found).toBe(false);
    expect(res1.status).toBe("not_found");

    const res2 = buildGiftCardBalanceResult(undefined);
    expect(res2.found).toBe(false);
    expect(res2.status).toBe("not_found");
  });

  it("identifies void status and excludes sensitive data", () => {
    const card = mockGiftCard({ status: "void" });
    const res = buildGiftCardBalanceResult(card);

    expect(res.found).toBe(true);
    expect(res.status).toBe("void");
    expect(res.availableCents).toBe(0);
    expect(res).not.toHaveProperty("id");
    expect(res).not.toHaveProperty("recipient_name");
    expect(res).not.toHaveProperty("recipient_contact");
    expect(res).not.toHaveProperty("note");
    expect(res).not.toHaveProperty("issued_by");
  });

  it("identifies expired cards and sets available balance to 0", () => {
    const card = mockGiftCard({
      expires_at: new Date("2025-01-01T00:00:00Z"),
    });
    const now = new Date("2026-01-01T00:00:00Z");
    const res = buildGiftCardBalanceResult(card, now);

    expect(res.found).toBe(true);
    expect(res.status).toBe("expired");
    expect(res.availableCents).toBe(0);
    expect(res).not.toHaveProperty("id");
    expect(res).not.toHaveProperty("recipient_name");
  });

  it("identifies zero balance cards", () => {
    const card = mockGiftCard({
      balance_cents: 0,
      reserved_cents: 0,
    });
    const res = buildGiftCardBalanceResult(card);

    expect(res.found).toBe(true);
    expect(res.status).toBe("zero_balance");
    expect(res.availableCents).toBe(0);
    expect(res).not.toHaveProperty("id");
    expect(res).not.toHaveProperty("recipient_name");
  });

  it("identifies cards with full reserve as zero available balance", () => {
    const card = mockGiftCard({
      balance_cents: 5000,
      reserved_cents: 5000,
    });
    const res = buildGiftCardBalanceResult(card);

    expect(res.found).toBe(true);
    expect(res.status).toBe("zero_balance");
    expect(res.availableCents).toBe(0);
    expect(res.balanceCents).toBe(5000);
  });

  it("identifies active cards and calculates usable balance", () => {
    const card = mockGiftCard({
      balance_cents: 5000,
      reserved_cents: 1500,
    });
    const res = buildGiftCardBalanceResult(card);

    expect(res.found).toBe(true);
    expect(res.status).toBe("active");
    expect(res.availableCents).toBe(3500);
    expect(res.initialCents).toBe(5000);
    expect(res.balanceCents).toBe(5000);
    expect(res).not.toHaveProperty("id");
    expect(res).not.toHaveProperty("recipient_name");
  });

  it("formats date in Australia/Sydney timezone for en and es", () => {
    const date = new Date("2029-11-15T00:00:00Z");
    const formattedEn = formatGiftCardExpiryDate(date, "en");
    const formattedEs = formatGiftCardExpiryDate(date, "es");

    expect(formattedEn).toContain("2029");
    expect(formattedEs).toContain("2029");
    expect(formattedEn).toContain("November");
    expect(formattedEs.toLowerCase()).toContain("noviembre");
  });
});
