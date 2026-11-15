import { describe, expect, it } from "vitest";

import {
  GIFT_CARD_ALPHABET,
  GIFT_CARD_AMOUNTS_CENTS,
  generateGiftCardCode,
  giftCardAvailableCents,
  isGiftCardUsable,
  normalizeGiftCardCode,
} from "../src/lib/gift-cards";

describe("gift card unit tests", () => {
  describe("generateGiftCardCode", () => {
    it("generates a code with format XXXX-XXXX-XXXX-XXXX and length 19", () => {
      const code = generateGiftCardCode();
      expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(code.length).toBe(19);
    });

    it("only uses characters from GIFT_CARD_ALPHABET (no 0, O, 1, I)", () => {
      for (let i = 0; i < 20; i++) {
        const code = generateGiftCardCode();
        const raw = code.replace(/-/g, "");
        for (const char of raw) {
          expect(GIFT_CARD_ALPHABET).toContain(char);
          expect(["0", "O", "1", "I"]).not.toContain(char);
        }
      }
    });

    it("generates unique codes across multiple invocations", () => {
      const codes = new Set<string>();
      for (let i = 0; i < 50; i++) {
        codes.add(generateGiftCardCode());
      }
      expect(codes.size).toBe(50);
    });
  });

  describe("normalizeGiftCardCode", () => {
    it("returns null for null, undefined, or empty values", () => {
      expect(normalizeGiftCardCode(null)).toBeNull();
      expect(normalizeGiftCardCode(undefined)).toBeNull();
      expect(normalizeGiftCardCode("")).toBeNull();
      expect(normalizeGiftCardCode("   ")).toBeNull();
    });

    it("normalizes lowercase and unformatted codes to XXXX-XXXX-XXXX-XXXX", () => {
      const input = "23456789abcdefgh";
      const normalized = normalizeGiftCardCode(input);
      expect(normalized).toBe("2345-6789-ABCD-EFGH");
    });

    it("strips whitespace and hyphens correctly", () => {
      const input = " 2345 - 6789 - abcd - efgh ";
      const normalized = normalizeGiftCardCode(input);
      expect(normalized).toBe("2345-6789-ABCD-EFGH");
    });

    it("returns null if length is not exactly 16 characters", () => {
      expect(normalizeGiftCardCode("2345-6789-ABCD")).toBeNull(); // 12 chars
      expect(normalizeGiftCardCode("2345-6789-ABCD-EFGH-JK23")).toBeNull(); // 20 chars
    });

    it("returns null if input contains ambiguous or invalid characters", () => {
      expect(normalizeGiftCardCode("0345-6789-ABCD-EFGH")).toBeNull(); // '0'
      expect(normalizeGiftCardCode("O345-6789-ABCD-EFGH")).toBeNull(); // 'O'
      expect(normalizeGiftCardCode("1345-6789-ABCD-EFGH")).toBeNull(); // '1'
      expect(normalizeGiftCardCode("I345-6789-ABCD-EFGH")).toBeNull(); // 'I'
      expect(normalizeGiftCardCode("!345-6789-ABCD-EFGH")).toBeNull(); // '!'
    });
  });

  describe("giftCardAvailableCents", () => {
    it("returns balance minus reserved", () => {
      expect(giftCardAvailableCents({ balance_cents: 5000, reserved_cents: 2000 })).toBe(3000);
      expect(giftCardAvailableCents({ balance_cents: 10000, reserved_cents: 0 })).toBe(10000);
    });

    it("returns 0 when reserved equals or exceeds balance", () => {
      expect(giftCardAvailableCents({ balance_cents: 5000, reserved_cents: 5000 })).toBe(0);
      expect(giftCardAvailableCents({ balance_cents: 5000, reserved_cents: 6000 })).toBe(0);
    });
  });

  describe("isGiftCardUsable", () => {
    const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365);
    const past = new Date(Date.now() - 1000 * 60 * 60);

    it("returns true when active, not expired, and has available balance", () => {
      const card = {
        status: "active",
        balance_cents: 5000,
        reserved_cents: 1000,
        expires_at: future,
      };
      expect(isGiftCardUsable(card)).toBe(true);
    });

    it("returns false when card is void", () => {
      const card = {
        status: "void",
        balance_cents: 5000,
        reserved_cents: 0,
        expires_at: future,
      };
      expect(isGiftCardUsable(card)).toBe(false);
    });

    it("returns false when card is expired", () => {
      const card = {
        status: "active",
        balance_cents: 5000,
        reserved_cents: 0,
        expires_at: past,
      };
      expect(isGiftCardUsable(card)).toBe(false);
    });

    it("returns false when available balance is zero", () => {
      const card = {
        status: "active",
        balance_cents: 5000,
        reserved_cents: 5000,
        expires_at: future,
      };
      expect(isGiftCardUsable(card)).toBe(false);
    });
  });

  describe("GIFT_CARD_AMOUNTS_CENTS", () => {
    it("contains fixed allowed amounts [2500, 5000, 10000, 15000]", () => {
      expect(GIFT_CARD_AMOUNTS_CENTS).toEqual([2500, 5000, 10000, 15000]);
    });
  });
});
