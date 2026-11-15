"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import {
  getIssueGiftCardSchema,
  getVoidGiftCardSchema,
} from "@/lib/admin-gift-cards-form";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { giftCards } from "@/lib/db/schema";
import {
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
