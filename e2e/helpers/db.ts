import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required for e2e tests (.env.local)");

// prepare: false keeps it compatible with the transaction-mode pooler.
export const sql = postgres(url, { prepare: false, max: 1 });

export interface StockRow {
  stock_on_hand: number;
  stock_reserved: number;
}

export interface TrackedVariant {
  id: string;
  sku: string;
  title: string;
  product_slug: string;
}

/** A tracked, active variant with room for at least two reservations. */
export async function pickVariantWithStock(): Promise<TrackedVariant> {
  const [row] = await sql<TrackedVariant[]>`
    select v.id,
           v.sku,
           v.title,
           p.slug as product_slug
      from variants v
      join products p on p.id = v.product_id
      join inventory i on i.variant_id = v.id
     where p.status = 'active'
       and v.status = 'active'
       and v.track_inventory
       and not v.allow_backorder
       and i.stock_available >= 2
     order by i.stock_available desc, v.sku
     limit 1`;
  if (!row) throw new Error("No variant with stock_available >= 2; run npm run db:seed");
  return row;
}

export async function getProductVariant(productId: string): Promise<TrackedVariant> {
  const [row] = await sql<TrackedVariant[]>`
    select v.id,
           v.sku,
           v.title,
           p.slug as product_slug
      from variants v
      join products p on p.id = v.product_id
     where p.id = ${productId}
       and v.status = 'active'
     order by v.position asc
     limit 1`;
  if (!row) throw new Error(`No active variant found for product ${productId}`);
  return row;
}

export async function readStock(variantId: string): Promise<StockRow> {
  const [row] = await sql<StockRow[]>`
    select stock_on_hand, stock_reserved from inventory where variant_id = ${variantId}`;
  if (!row) throw new Error(`No inventory row for variant ${variantId}`);
  return row;
}

export async function readOrderRef(orderId: string): Promise<string> {
  const [row] = await sql<{ order_ref: string }[]>`
    select order_ref from orders where id = ${orderId}`;
  if (!row) throw new Error(`Order ${orderId} not found`);
  return row.order_ref;
}

/** Push the order past its TTL and run the same job pg_cron runs. */
export async function expireOrder(orderId: string): Promise<void> {
  await sql`update orders set expires_at = now() - interval '1 minute' where id = ${orderId}`;
  await sql`select expire_unpaid_orders()`;
}

/** Flush orders that are already overdue so they cannot skew stock deltas mid-test. */
export async function expireOverdueOrders(): Promise<void> {
  await sql`select expire_unpaid_orders()`;
}

export interface IssuedGiftCard {
  id: string;
  code: string;
  amount_cents: number;
}

/** Issues a gift card via SQL issue_gift_card function (never raw insert). */
export async function issueGiftCardForE2E(amountCents: number): Promise<IssuedGiftCard> {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () =>
    Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  const code = `${part()}-${part()}-${part()}-${part()}`;

  const [row] = await sql<{ id: string }[]>`
    select issue_gift_card(
      ${code}::text,
      ${amountCents}::integer
    ) as id
  `;

  return {
    id: row.id,
    code,
    amount_cents: amountCents,
  };
}
