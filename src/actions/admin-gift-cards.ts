"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { giftCards } from "@/lib/db/schema";
import {
  GIFT_CARD_AMOUNTS_CENTS,
  GiftCardError,
  issueGiftCard,
  voidGiftCard,
} from "@/lib/gift-cards";
import {
  adminGiftCardsMessages,
  type AdminGiftCardsMessages,
} from "@/lib/i18n/messages/admin-gift-cards";
import { getLocale } from "@/lib/i18n/server";

export type IssueGiftCardActionState = {
  error?: string | null;
} | null;

export type VoidGiftCardActionState = {
  error?: string | null;
  success?: boolean;
} | null;

export function getIssueGiftCardSchema(t: AdminGiftCardsMessages) {
  return z.object({
    amountCents: z.preprocess(
      (val) => {
        if (typeof val === "string") {
          const parsed = parseInt(val, 10);
          return Number.isNaN(parsed) ? val : parsed;
        }
        return val;
      },
      z.union(
        [
          z.literal(2500),
          z.literal(5000),
          z.literal(10000),
          z.literal(15000),
        ],
        { message: t.actions.AMOUNT_NOT_ALLOWED },
      ),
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

function translateGiftCardError(
  err: GiftCardError,
  t: AdminGiftCardsMessages,
): string {
  if (err.code && t.actions[err.code]) {
    return t.actions[err.code];
  }
  return err.message;
}

/**
 * Server action to issue a new gift card.
 * Redirects to /admin/gift-cards/[id] upon success.
 */
export async function issueGiftCardAction(
  _prevState: IssueGiftCardActionState,
  formData: FormData,
): Promise<IssueGiftCardActionState> {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminGiftCardsMessages[locale];

  const parsed = getIssueGiftCardSchema(t).safeParse(
    Object.fromEntries(formData),
  );

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  let createdCardId: string;

  try {
    const db = getDb();
    const card = await issueGiftCard(db, {
      amountCents: parsed.data.amountCents,
      recipientName: parsed.data.recipientName,
      recipientContact: parsed.data.recipientContact,
      note: parsed.data.note,
      adminId: admin.id,
    });
    createdCardId = card.id;
  } catch (err: unknown) {
    if (err instanceof GiftCardError) {
      return { error: translateGiftCardError(err, t) };
    }
    console.error("Error in issueGiftCardAction:", err);
    return { error: t.actions.genericError };
  }

  revalidatePath("/admin/gift-cards");
  redirect(`/admin/gift-cards/${createdCardId}`);
}

/**
 * Server action to void an existing gift card.
 */
export async function voidGiftCardAction(
  _prevState: VoidGiftCardActionState,
  formData: FormData,
): Promise<VoidGiftCardActionState> {
  const admin = await requireAdmin();
  const locale = await getLocale();
  const t = adminGiftCardsMessages[locale];

  const parsed = getVoidGiftCardSchema(t).safeParse(
    Object.fromEntries(formData),
  );

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.actions.invalidData,
    };
  }

  try {
    const db = getDb();

    // Verify card exists and is not already voided
    const [card] = await db
      .select({ id: giftCards.id, status: giftCards.status })
      .from(giftCards)
      .where(eq(giftCards.id, parsed.data.id))
      .limit(1);

    if (!card) {
      return { error: t.actions.GIFT_CARD_NOT_FOUND };
    }

    if (card.status === "void") {
      return { error: t.actions.alreadyVoided };
    }

    await voidGiftCard(db, {
      id: parsed.data.id,
      adminId: admin.id,
      note: parsed.data.note,
    });
  } catch (err: unknown) {
    if (err instanceof GiftCardError) {
      return { error: translateGiftCardError(err, t) };
    }
    console.error("Error in voidGiftCardAction:", err);
    return { error: t.actions.genericError };
  }

  revalidatePath("/admin/gift-cards");
  revalidatePath(`/admin/gift-cards/${parsed.data.id}`);
  return { success: true };
}
