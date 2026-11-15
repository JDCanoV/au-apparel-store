"use server";

import { z } from "zod";

import { getDb } from "@/lib/db";
import { formatAud } from "@/lib/money";
import {
  checkGiftCardBalance,
  formatGiftCardExpiryDate,
} from "@/lib/gift-card-balance";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { giftCardsMessages } from "@/lib/i18n/messages/gift-cards";
import { getLocale } from "@/lib/i18n/server";
import { isDbConfigured } from "@/lib/env";

export interface GiftCardBalanceView {
  status: "active" | "zero_balance" | "expired" | "void";
  code: string;
  initialFormatted: string;
  availableFormatted: string;
  expiresFormatted: string;
  statusLabel: string;
  notice?: string;
}

export interface GiftCardBalanceActionState {
  code?: string;
  error?: string | null;
  result?: GiftCardBalanceView | null;
}

const checkBalanceSchema = z.object({
  code: z.string().trim().min(1),
});

/**
 * Server action to check a gift card's available balance and expiry date (Read-only).
 * Accepts formatted or raw code (with/without hyphens, upper/lowercase).
 * Returns translated messages according to current locale.
 */
export async function checkGiftCardBalanceAction(
  _prevState: GiftCardBalanceActionState | undefined,
  formData: FormData,
): Promise<GiftCardBalanceActionState> {
  let locale: Locale = DEFAULT_LOCALE;
  try {
    locale = await getLocale();
  } catch {
    locale = DEFAULT_LOCALE;
  }
  const t = giftCardsMessages[locale];

  const rawCode = formData.get("code");
  const codeString = typeof rawCode === "string" ? rawCode.trim() : "";

  const parsed = checkBalanceSchema.safeParse({ code: codeString });
  if (!parsed.success) {
    return {
      code: codeString,
      error: t.balance.notFound,
      result: null,
    };
  }

  if (!isDbConfigured) {
    return {
      code: codeString,
      error: t.balance.genericError,
      result: null,
    };
  }

  try {
    const db = getDb();
    const result = await checkGiftCardBalance(db, parsed.data.code);

    if (!result.found || result.status === "not_found") {
      return {
        code: codeString,
        error: t.balance.notFound,
        result: null,
      };
    }

    const expiresFormatted = result.expiresAt
      ? formatGiftCardExpiryDate(result.expiresAt, locale)
      : "";
    const initialFormatted = formatAud(result.initialCents ?? 0);
    const availableFormatted = formatAud(result.availableCents ?? 0);
    const cardCode = result.code ?? parsed.data.code;

    if (result.status === "void") {
      return {
        code: cardCode,
        error: null,
        result: {
          status: "void",
          code: cardCode,
          initialFormatted,
          availableFormatted: formatAud(0),
          expiresFormatted,
          statusLabel: t.balance.statusVoid,
          notice: t.balance.voidNotice,
        },
      };
    }

    if (result.status === "expired") {
      return {
        code: cardCode,
        error: null,
        result: {
          status: "expired",
          code: cardCode,
          initialFormatted,
          availableFormatted: formatAud(0),
          expiresFormatted,
          statusLabel: t.balance.statusExpired,
          notice: t.balance.expiredNotice,
        },
      };
    }

    if (result.status === "zero_balance") {
      return {
        code: cardCode,
        error: null,
        result: {
          status: "zero_balance",
          code: cardCode,
          initialFormatted,
          availableFormatted: formatAud(0),
          expiresFormatted,
          statusLabel: t.balance.statusZeroBalance,
          notice: t.balance.zeroBalanceNotice,
        },
      };
    }

    return {
      code: cardCode,
      error: null,
      result: {
        status: "active",
        code: cardCode,
        initialFormatted,
        availableFormatted,
        expiresFormatted,
        statusLabel: t.balance.statusActive,
      },
    };
  } catch (err) {
    console.error("Error in checkGiftCardBalanceAction:", err);
    return {
      code: codeString,
      error: t.balance.genericError,
      result: null,
    };
  }
}
