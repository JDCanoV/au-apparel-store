import type { GiftCard } from "@/lib/db/schema";
import { giftCardAvailableCents } from "@/lib/gift-card-amounts";
import type { Locale } from "@/lib/i18n/config";

export type GiftCardDisplayStatus = "active" | "depleted" | "expired" | "void";

export function getGiftCardDisplayStatus(
  card: Pick<
    GiftCard,
    "status" | "balance_cents" | "reserved_cents" | "expires_at"
  >,
  now: Date = new Date(),
): GiftCardDisplayStatus {
  if (card.status === "void") return "void";
  if (new Date(card.expires_at).getTime() <= now.getTime()) return "expired";
  if (card.balance_cents <= 0 || giftCardAvailableCents(card) <= 0) {
    return "depleted";
  }
  return "active";
}

export function maskGiftCardCode(code: string): string {
  const last4 = code.length >= 4 ? code.slice(-4) : code;
  return `****-****-****-${last4}`;
}

export function formatSydneyDateTime(
  date: Date | string | null,
  locale: Locale,
): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}

export function formatSydneyDate(
  date: Date | string | null,
  locale: Locale,
): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-AU", {
    dateStyle: "medium",
    timeZone: "Australia/Sydney",
  }).format(new Date(date));
}
