import type * as schema from "./db/schema";

/**
 * Fixed amounts allowed for gift cards in integer cents (AUD).
 */
export const GIFT_CARD_AMOUNTS_CENTS = [2500, 5000, 10000, 15000] as const;
export type GiftCardAmountCents = (typeof GIFT_CARD_AMOUNTS_CENTS)[number];

/**
 * Pure helper: calculates available balance (balance_cents - reserved_cents).
 */
export function giftCardAvailableCents(
  card: Pick<schema.GiftCard, "balance_cents" | "reserved_cents">,
): number {
  return Math.max(0, card.balance_cents - card.reserved_cents);
}
