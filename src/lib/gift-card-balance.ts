import type { GiftCardsExecutor } from "./gift-cards";
import {
  getGiftCardByCode,
  giftCardAvailableCents,
  normalizeGiftCardCode,
} from "./gift-cards";
import type * as schema from "./db/schema";
import type { Locale } from "./i18n/config";

export type GiftCardBalanceStatus =
  | "active"
  | "zero_balance"
  | "expired"
  | "void"
  | "not_found";

export interface GiftCardBalanceResult {
  found: boolean;
  status: GiftCardBalanceStatus;
  code?: string;
  initialCents?: number;
  balanceCents?: number;
  reservedCents?: number;
  availableCents?: number;
  expiresAt?: Date;
}

/**
 * Pure function: maps a GiftCard row (or null) to a safe GiftCardBalanceResult.
 * Sensitive fields (recipient_name, recipient_contact, note, id, issued_by) are strictly omitted.
 */
export function buildGiftCardBalanceResult(
  card: schema.GiftCard | null | undefined,
  now: Date = new Date(),
): GiftCardBalanceResult {
  if (!card) {
    return {
      found: false,
      status: "not_found",
    };
  }

  // 1. Check voided status
  if (card.status === "void") {
    return {
      found: true,
      status: "void",
      code: card.code,
      initialCents: card.initial_cents,
      balanceCents: card.balance_cents,
      reservedCents: card.reserved_cents,
      availableCents: 0,
      expiresAt: card.expires_at,
    };
  }

  // 2. Check expiration
  const isExpired = new Date(card.expires_at).getTime() <= now.getTime();
  if (isExpired) {
    return {
      found: true,
      status: "expired",
      code: card.code,
      initialCents: card.initial_cents,
      balanceCents: card.balance_cents,
      reservedCents: card.reserved_cents,
      availableCents: 0,
      expiresAt: card.expires_at,
    };
  }

  // 3. Check available balance
  const available = giftCardAvailableCents(card);
  if (available <= 0) {
    return {
      found: true,
      status: "zero_balance",
      code: card.code,
      initialCents: card.initial_cents,
      balanceCents: card.balance_cents,
      reservedCents: card.reserved_cents,
      availableCents: 0,
      expiresAt: card.expires_at,
    };
  }

  // 4. Active with usable balance
  return {
    found: true,
    status: "active",
    code: card.code,
    initialCents: card.initial_cents,
    balanceCents: card.balance_cents,
    reservedCents: card.reserved_cents,
    availableCents: available,
    expiresAt: card.expires_at,
  };
}

/**
 * Domain query: looks up a gift card by its raw code and constructs a sanitized balance query result.
 * Sensitive fields (recipient_name, recipient_contact, note, id, issued_by) are strictly omitted.
 */
export async function checkGiftCardBalance(
  db: GiftCardsExecutor,
  rawCode: string,
  now: Date = new Date(),
): Promise<GiftCardBalanceResult> {
  const normalized = normalizeGiftCardCode(rawCode);
  if (!normalized) {
    return {
      found: false,
      status: "not_found",
    };
  }

  const card = await getGiftCardByCode(db, normalized);
  return buildGiftCardBalanceResult(card, now);
}

export const getGiftCardBalance = checkGiftCardBalance;

/**
 * Formats a gift card expiry date with day, month, year in Australia/Sydney timezone according to locale.
 */
export function formatGiftCardExpiryDate(
  date: Date | string,
  locale: Locale,
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Australia/Sydney",
  }).format(d);
}
