import { z } from "zod";

import {
  GIFT_CARD_AMOUNTS_CENTS,
  type GiftCardAmountCents,
} from "@/lib/gift-card-amounts";
import type { AdminGiftCardsMessages } from "@/lib/i18n/messages/admin-gift-cards";

export function getIssueGiftCardSchema(t: AdminGiftCardsMessages) {
  return z.object({
    amountCents: z.coerce
      .number()
      .refine(
        (val): val is GiftCardAmountCents =>
          (GIFT_CARD_AMOUNTS_CENTS as readonly number[]).includes(val),
        { message: t.actions.AMOUNT_NOT_ALLOWED },
      ),
    recipientName: z
      .string()
      .trim()
      .max(80, t.actions.recipientNameTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    recipientContact: z
      .string()
      .trim()
      .optional()
      .or(z.literal(""))
      .refine(
        (val) => !val || /^\+[1-9]\d{6,14}$/.test(val),
        t.actions.recipientContactInvalid,
      )
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    note: z
      .string()
      .trim()
      .max(200, t.actions.noteTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => (val && val.length > 0 ? val : undefined)),
  });
}

export function getVoidGiftCardSchema(t: AdminGiftCardsMessages) {
  return z.object({
    id: z.string().uuid(t.actions.CODE_INVALID),
    note: z
      .string()
      .trim()
      .max(200, t.actions.voidReasonTooLong)
      .optional()
      .or(z.literal(""))
      .transform((val) => (val && val.length > 0 ? val : undefined)),
  });
}
