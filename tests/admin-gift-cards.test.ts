import { describe, expect, it } from "vitest";

import {
  getIssueGiftCardSchema,
  getVoidGiftCardSchema,
} from "../src/lib/admin-gift-cards-form";
import {
  getGiftCardDisplayStatus,
  maskGiftCardCode,
} from "../src/components/admin/GiftCardComponents";
import { GIFT_CARD_AMOUNTS_CENTS } from "../src/lib/gift-cards";
import { format } from "../src/lib/i18n/format";
import { adminGiftCardsMessages } from "../src/lib/i18n/messages/admin-gift-cards";
import { formatAud } from "../src/lib/money";

describe("admin gift cards helpers", () => {
  describe("maskGiftCardCode", () => {
    it("masks all but the last 4 characters", () => {
      expect(maskGiftCardCode("ABCD-EFGH-JKLM-NPQR")).toBe("****-****-****-NPQR");
      expect(maskGiftCardCode("2345-6789-ABCD-EFGH")).toBe("****-****-****-EFGH");
      expect(maskGiftCardCode("1234")).toBe("****-****-****-1234");
    });
  });

  describe("getGiftCardDisplayStatus", () => {
    const futureDate = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365);
    const pastDate = new Date(Date.now() - 1000 * 60 * 60);

    it("returns 'void' when status is void regardless of dates or balance", () => {
      const card = {
        status: "void",
        balance_cents: 5000,
        reserved_cents: 0,
        expires_at: futureDate,
      };
      expect(getGiftCardDisplayStatus(card)).toBe("void");
    });

    it("returns 'expired' when expiration date is in the past", () => {
      const card = {
        status: "active",
        balance_cents: 5000,
        reserved_cents: 0,
        expires_at: pastDate,
      };
      expect(getGiftCardDisplayStatus(card)).toBe("expired");
    });

    it("returns 'depleted' when balance is 0 or all reserved", () => {
      const zeroBalance = {
        status: "active",
        balance_cents: 0,
        reserved_cents: 0,
        expires_at: futureDate,
      };
      expect(getGiftCardDisplayStatus(zeroBalance)).toBe("depleted");

      const allReserved = {
        status: "active",
        balance_cents: 5000,
        reserved_cents: 5000,
        expires_at: futureDate,
      };
      expect(getGiftCardDisplayStatus(allReserved)).toBe("depleted");
    });

    it("returns 'active' when usable and positive available balance", () => {
      const activeCard = {
        status: "active",
        balance_cents: 5000,
        reserved_cents: 1000,
        expires_at: futureDate,
      };
      expect(getGiftCardDisplayStatus(activeCard)).toBe("active");
    });
  });

  describe("GIFT_CARD_AMOUNTS_CENTS", () => {
    it("contains exactly allowed fixed amounts: 25, 50, 100, 150 AUD", () => {
      expect(GIFT_CARD_AMOUNTS_CENTS).toEqual([2500, 5000, 10000, 15000]);
    });
  });

  describe("WhatsApp message template", () => {
    it("formats message with amount, code, expiry and checkout mention in both languages", () => {
      const code = "ABCD-EFGH-JKLM-NPQR";
      const amount = formatAud(5000);
      const expires = "15/11/2027";

      const esMsg = format(adminGiftCardsMessages.es.detail.whatsAppMessage, {
        amount,
        code,
        expires,
      });
      expect(esMsg).toContain(code);
      expect(esMsg).toContain(amount);
      expect(esMsg).toContain(expires);
      expect(esMsg).toContain("checkout");

      const enMsg = format(adminGiftCardsMessages.en.detail.whatsAppMessage, {
        amount,
        code,
        expires,
      });
      expect(enMsg).toContain(code);
      expect(enMsg).toContain(amount);
      expect(enMsg).toContain(expires);
      expect(enMsg).toContain("checkout");
    });
  });

  describe("action schema validation", () => {
    const t = adminGiftCardsMessages.es;
    const issueSchema = getIssueGiftCardSchema(t);
    const voidSchema = getVoidGiftCardSchema(t);

    it("accepts valid issue inputs with strings or numbers", () => {
      const valid1 = issueSchema.safeParse({
        amountCents: "5000",
        recipientName: "María",
        recipientContact: "+61412345678",
        note: "Nota de prueba",
      });
      expect(valid1.success).toBe(true);
      if (valid1.success) {
        expect(valid1.data.amountCents).toBe(5000);
        expect(valid1.data.recipientName).toBe("María");
        expect(valid1.data.recipientContact).toBe("+61412345678");
        expect(valid1.data.note).toBe("Nota de prueba");
      }

      const validMinimal = issueSchema.safeParse({
        amountCents: 2500,
        recipientName: "",
        recipientContact: "",
        note: "",
      });
      expect(validMinimal.success).toBe(true);
      if (validMinimal.success) {
        expect(validMinimal.data.amountCents).toBe(2500);
        expect(validMinimal.data.recipientName).toBeUndefined();
        expect(validMinimal.data.recipientContact).toBeUndefined();
        expect(validMinimal.data.note).toBeUndefined();
      }
    });

    it("rejects amounts not in GIFT_CARD_AMOUNTS_CENTS", () => {
      const invalidAmount = issueSchema.safeParse({
        amountCents: "3000",
      });
      expect(invalidAmount.success).toBe(false);
      if (!invalidAmount.success) {
        expect(invalidAmount.error.issues[0].message).toBe(t.actions.AMOUNT_NOT_ALLOWED);
      }
    });

    it("rejects invalid WhatsApp numbers that do not match checkout international regex", () => {
      const invalidPhones = ["0412345678", "61412345678", "invalid", "+0123456"];
      for (const phone of invalidPhones) {
        const res = issueSchema.safeParse({
          amountCents: 5000,
          recipientContact: phone,
        });
        expect(res.success).toBe(false);
      }
    });

    it("rejects recipient names longer than 80 chars and notes longer than 200 chars", () => {
      const tooLongName = issueSchema.safeParse({
        amountCents: 5000,
        recipientName: "A".repeat(81),
      });
      expect(tooLongName.success).toBe(false);

      const tooLongNote = issueSchema.safeParse({
        amountCents: 5000,
        note: "A".repeat(201),
      });
      expect(tooLongNote.success).toBe(false);
    });

    it("validates void input with UUID and optional note", () => {
      const validVoid = voidSchema.safeParse({
        id: "123e4567-e89b-42d3-a456-426614174000",
        note: "Cancelado por el cliente",
      });
      expect(validVoid.success).toBe(true);

      const invalidId = voidSchema.safeParse({
        id: "not-a-uuid",
      });
      expect(invalidId.success).toBe(false);

      const tooLongVoidNote = voidSchema.safeParse({
        id: "123e4567-e89b-42d3-a456-426614174000",
        note: "A".repeat(201),
      });
      expect(tooLongVoidNote.success).toBe(false);
    });
  });
});
