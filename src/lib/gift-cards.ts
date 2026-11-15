import crypto from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { giftCards, giftCardHolds, giftCardTransactions } from "./db/schema";
import type * as schema from "./db/schema";
import { pgError } from "./admin-catalog";

export type GiftCardsDb = PostgresJsDatabase<typeof schema>;
export type GiftCardsTx = Parameters<Parameters<GiftCardsDb["transaction"]>[0]>[0];
export type GiftCardsExecutor = GiftCardsDb | GiftCardsTx;

/**
 * Fixed amounts allowed for gift cards in integer cents (AUD).
 */
export const GIFT_CARD_AMOUNTS_CENTS = [2500, 5000, 10000, 15000] as const;
export type GiftCardAmountCents = (typeof GIFT_CARD_AMOUNTS_CENTS)[number];

/**
 * Alphabet with no ambiguous characters (no 0, O, 1, I).
 */
export const GIFT_CARD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type GiftCardErrorCode =
  | "AMOUNT_NOT_ALLOWED"
  | "CODE_INVALID"
  | "GIFT_CARD_NOT_FOUND"
  | "GIFT_CARD_VOID"
  | "GIFT_CARD_EXPIRED"
  | "GIFT_CARD_INSUFFICIENT"
  | "GIFT_CARD_HAS_HOLDS"
  | "GIFT_CARD_COLLISION"
  | "GIFT_CARD_ERROR";

export class GiftCardError extends Error {
  constructor(
    message: string,
    readonly code: GiftCardErrorCode,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "GiftCardError";
  }
}

/**
 * Translates Postgres/Drizzle SQL errors into strongly typed GiftCardError.
 */
export function translateSqlError(err: unknown): never {
  if (err instanceof GiftCardError) {
    throw err;
  }
  const { code, message } = pgError(err);
  if (message.includes("GIFT_CARD_NOT_FOUND")) {
    throw new GiftCardError("Tarjeta de regalo no encontrada", "GIFT_CARD_NOT_FOUND", { cause: err });
  }
  if (message.includes("GIFT_CARD_VOID")) {
    throw new GiftCardError("La tarjeta de regalo ha sido anulada", "GIFT_CARD_VOID", { cause: err });
  }
  if (message.includes("GIFT_CARD_EXPIRED")) {
    throw new GiftCardError("La tarjeta de regalo ha expirado", "GIFT_CARD_EXPIRED", { cause: err });
  }
  if (message.includes("GIFT_CARD_INSUFFICIENT")) {
    throw new GiftCardError("Saldo insuficiente en la tarjeta de regalo", "GIFT_CARD_INSUFFICIENT", { cause: err });
  }
  if (message.includes("GIFT_CARD_HAS_HOLDS")) {
    throw new GiftCardError("No se puede anular una tarjeta con retenciones activas", "GIFT_CARD_HAS_HOLDS", { cause: err });
  }
  if (code === "23505") {
    throw new GiftCardError("El código de tarjeta de regalo ya existe", "GIFT_CARD_COLLISION", { cause: err });
  }
  throw new GiftCardError(message || "Error en la operación de tarjeta de regalo", "GIFT_CARD_ERROR", { cause: err });
}

/**
 * Generates a random 16-character gift card code formatted as XXXX-XXXX-XXXX-XXXX.
 */
export function generateGiftCardCode(): string {
  const chars: string[] = [];
  for (let i = 0; i < 16; i++) {
    const idx = crypto.randomInt(0, GIFT_CARD_ALPHABET.length);
    chars.push(GIFT_CARD_ALPHABET[idx]);
  }
  return [
    chars.slice(0, 4).join(""),
    chars.slice(4, 8).join(""),
    chars.slice(8, 12).join(""),
    chars.slice(12, 16).join(""),
  ].join("-");
}

/**
 * Normalizes input code by trimming whitespace and hyphens, uppercase, and validating characters.
 * Returns formatted code XXXX-XXXX-XXXX-XXXX or null if invalid.
 */
export function normalizeGiftCardCode(input: string | null | undefined): string | null {
  if (!input || typeof input !== "string") {
    return null;
  }
  const clean = input.replace(/[\s-]+/g, "").toUpperCase();
  if (clean.length !== 16) {
    return null;
  }
  for (let i = 0; i < 16; i++) {
    if (!GIFT_CARD_ALPHABET.includes(clean[i])) {
      return null;
    }
  }
  return [
    clean.slice(0, 4),
    clean.slice(4, 8),
    clean.slice(8, 12),
    clean.slice(12, 16),
  ].join("-");
}

/**
 * Pure helper: calculates available balance (balance_cents - reserved_cents).
 */
export function giftCardAvailableCents(
  card: Pick<schema.GiftCard, "balance_cents" | "reserved_cents">,
): number {
  return Math.max(0, card.balance_cents - card.reserved_cents);
}

/**
 * Pure helper: checks if a gift card is usable for purchase.
 */
export function isGiftCardUsable(
  card: Pick<schema.GiftCard, "status" | "balance_cents" | "reserved_cents" | "expires_at">,
  now: Date = new Date(),
): boolean {
  if (card.status !== "active") {
    return false;
  }
  const expiryTime = new Date(card.expires_at).getTime();
  if (expiryTime <= now.getTime()) {
    return false;
  }
  return giftCardAvailableCents(card) > 0;
}

export interface IssueGiftCardParams {
  amountCents: number;
  recipientName?: string | null;
  recipientContact?: string | null;
  note?: string | null;
  adminId?: string | null;
  expiresAt?: Date | null;
}

/**
 * Issues a new gift card. Retries if generated code collides.
 */
export async function issueGiftCard(
  db: GiftCardsExecutor,
  params: IssueGiftCardParams,
): Promise<schema.GiftCard> {
  const { amountCents, recipientName, recipientContact, note, adminId, expiresAt } = params;

  if (!GIFT_CARD_AMOUNTS_CENTS.includes(amountCents as GiftCardAmountCents)) {
    throw new GiftCardError(
      `El monto ${amountCents} no está permitido para tarjetas de regalo`,
      "AMOUNT_NOT_ALLOWED",
    );
  }

  const maxRetries = 5;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const code = generateGiftCardCode();
    try {
      const expiresAtIso = expiresAt ? expiresAt.toISOString() : null;
      const res = (await db.execute(
        sql`select issue_gift_card(
          ${code}::text,
          ${amountCents}::integer,
          ${expiresAtIso}::timestamptz,
          ${recipientName ?? null}::text,
          ${recipientContact ?? null}::text,
          ${note ?? null}::text,
          ${adminId ?? null}::uuid
        ) as id`,
      )) as unknown as { id: string }[];

      const cardId = res[0]?.id;
      if (!cardId) {
        throw new GiftCardError("No se pudo emitir la tarjeta", "GIFT_CARD_ERROR");
      }

      const [card] = await db
        .select()
        .from(giftCards)
        .where(eq(giftCards.id, cardId))
        .limit(1);

      if (!card) {
        throw new GiftCardError("Tarjeta emitida no encontrada", "GIFT_CARD_NOT_FOUND");
      }

      return card;
    } catch (err) {
      const { code: pgCode } = pgError(err);
      if (pgCode === "23505" && attempt < maxRetries - 1) {
        continue;
      }
      translateSqlError(err);
    }
  }

  throw new GiftCardError(
    "No se pudo generar un código único para la tarjeta",
    "GIFT_CARD_COLLISION",
  );
}

/**
 * Finds a gift card by its code (normalizes before query).
 */
export async function getGiftCardByCode(
  db: GiftCardsExecutor,
  rawCode: string,
): Promise<schema.GiftCard | null> {
  const code = normalizeGiftCardCode(rawCode);
  if (!code) {
    return null;
  }

  const [card] = await db
    .select()
    .from(giftCards)
    .where(eq(giftCards.code, code))
    .limit(1);

  return card ?? null;
}

export interface ListGiftCardsFilters {
  status?: "active" | "void";
}

/**
 * Lists all gift cards with optional status filter.
 */
export async function listGiftCards(
  db: GiftCardsExecutor,
  filters?: ListGiftCardsFilters,
): Promise<schema.GiftCard[]> {
  const conditions = [];
  if (filters?.status) {
    conditions.push(eq(giftCards.status, filters.status));
  }

  const query = db.select().from(giftCards);
  if (conditions.length > 0) {
    return await query.where(conditions[0]).orderBy(desc(giftCards.created_at));
  }
  return await query.orderBy(desc(giftCards.created_at));
}

export interface GiftCardWithTransactions {
  card: schema.GiftCard;
  transactions: schema.GiftCardTransaction[];
}

/**
 * Retrieves a gift card together with its audit transactions.
 */
export async function getGiftCardWithTransactions(
  db: GiftCardsExecutor,
  id: string,
): Promise<GiftCardWithTransactions | null> {
  const [card] = await db
    .select()
    .from(giftCards)
    .where(eq(giftCards.id, id))
    .limit(1);

  if (!card) {
    return null;
  }

  const transactions = await db
    .select()
    .from(giftCardTransactions)
    .where(eq(giftCardTransactions.gift_card_id, id))
    .orderBy(desc(giftCardTransactions.created_at));

  return { card, transactions };
}

export interface VoidGiftCardParams {
  id: string;
  adminId?: string | null;
  note?: string | null;
}

/**
 * Voids a gift card if there are no active holds.
 */
export function voidGiftCard(
  db: GiftCardsExecutor,
  params: VoidGiftCardParams,
): Promise<void>;
export function voidGiftCard(
  db: GiftCardsExecutor,
  id: string,
  adminId?: string | null,
  note?: string | null,
): Promise<void>;
export async function voidGiftCard(
  db: GiftCardsExecutor,
  idOrParams: string | VoidGiftCardParams,
  adminId?: string | null,
  note?: string | null,
): Promise<void> {
  const id = typeof idOrParams === "string" ? idOrParams : idOrParams.id;
  const admin = typeof idOrParams === "string" ? adminId : idOrParams.adminId;
  const reason = typeof idOrParams === "string" ? note : idOrParams.note;

  try {
    await db.execute(
      sql`select void_gift_card(${id}::uuid, ${admin ?? null}::text, ${reason ?? null}::text)`,
    );
  } catch (err) {
    translateSqlError(err);
  }
}

export interface HoldGiftCardParams {
  code: string;
  orderId: string;
  amountCents: number;
}

/**
 * Holds balance from a gift card for an order. Idempotent.
 */
export function holdGiftCard(
  db: GiftCardsExecutor,
  params: HoldGiftCardParams,
): Promise<number>;
export function holdGiftCard(
  db: GiftCardsExecutor,
  code: string,
  orderId: string,
  amountCents: number,
): Promise<number>;
export async function holdGiftCard(
  db: GiftCardsExecutor,
  paramsOrCode: HoldGiftCardParams | string,
  orderIdParam?: string,
  amountCentsParam?: number,
): Promise<number> {
  const code = typeof paramsOrCode === "string" ? paramsOrCode : paramsOrCode.code;
  const orderId = typeof paramsOrCode === "string" ? orderIdParam! : paramsOrCode.orderId;
  const amountCents = typeof paramsOrCode === "string" ? amountCentsParam! : paramsOrCode.amountCents;

  const normalized = normalizeGiftCardCode(code);
  if (!normalized) {
    throw new GiftCardError("Código de tarjeta no válido", "CODE_INVALID");
  }

  try {
    const res = (await db.execute(
      sql`select hold_gift_card(${normalized}::text, ${orderId}::uuid, ${amountCents}::integer) as hold_gift_card`,
    )) as unknown as { hold_gift_card: number }[];
    return Number(res[0]?.hold_gift_card ?? 0);
  } catch (err) {
    translateSqlError(err);
  }
}

/**
 * Captures an active hold on a gift card. Idempotent.
 */
export async function captureGiftCardHold(
  db: GiftCardsExecutor,
  orderId: string,
): Promise<number> {
  try {
    const res = (await db.execute(
      sql`select capture_gift_card_hold(${orderId}::uuid) as capture_gift_card_hold`,
    )) as unknown as { capture_gift_card_hold: number }[];
    return Number(res[0]?.capture_gift_card_hold ?? 0);
  } catch (err) {
    translateSqlError(err);
  }
}

/**
 * Releases an active hold on a gift card. Idempotent.
 */
export async function releaseGiftCardHold(
  db: GiftCardsExecutor,
  orderId: string,
): Promise<number> {
  try {
    const res = (await db.execute(
      sql`select release_gift_card_hold(${orderId}::uuid) as release_gift_card_hold`,
    )) as unknown as { release_gift_card_hold: number }[];
    return Number(res[0]?.release_gift_card_hold ?? 0);
  } catch (err) {
    translateSqlError(err);
  }
}
