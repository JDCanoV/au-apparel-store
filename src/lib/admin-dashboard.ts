import { and, asc, eq, sql } from "drizzle-orm";

import { getPendingOrdersCount } from "@/lib/admin-orders";
import { getDb, type Db } from "@/lib/db";
import { inventory, orders, products, variants } from "@/lib/db/schema";

export interface PendingOrderItem {
  id: string;
  orderNumber: number;
  orderRef: string | null;
  customerName: string | null;
  email: string | null;
  phone: string | null;
  grandTotalCents: number;
  giftCardTotalCents: number;
  toTransferCents: number;
  createdAt: Date;
  placedAt: Date | null;
  expiresAt: Date | null;
}

export interface LowStockVariantItem {
  productId: string;
  productTitle: string;
  variantId: string;
  variantTitle: string;
  stockAvailable: number;
  lowStockThreshold: number;
  isSoldOut: boolean;
}

export interface DashboardMetrics {
  todaySalesCents: number;
  last7DaysSalesCents: number;
  activeProductsCount: number;
}

export interface AdminDashboardData {
  pendingOrdersCount: number;
  pendingOrders: PendingOrderItem[];
  lowStockVariants: LowStockVariantItem[];
  metrics: DashboardMetrics;
}

/**
 * Obtiene los pedidos pendientes de pago más antiguos (para atender primero).
 */
export async function getPendingOrders(
  options: { db?: Db; limit?: number } = {},
): Promise<PendingOrderItem[]> {
  const db = options.db ?? getDb();
  const limit = options.limit ?? 5;

  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.order_number,
      orderRef: orders.order_ref,
      customerName: orders.customer_name,
      email: orders.email,
      phone: orders.phone,
      grandTotalCents: orders.grand_total_cents,
      giftCardTotalCents: orders.gift_card_total_cents,
      createdAt: orders.created_at,
      placedAt: orders.placed_at,
      expiresAt: orders.expires_at,
    })
    .from(orders)
    .where(eq(orders.payment_status, "pending"))
    .orderBy(asc(orders.created_at))
    .limit(limit);

  return rows.map((r) => {
    const grandTotalCents = Number(r.grandTotalCents);
    const giftCardTotalCents = Number(r.giftCardTotalCents ?? 0);
    return {
      id: r.id,
      orderNumber: Number(r.orderNumber),
      orderRef: r.orderRef,
      customerName: r.customerName,
      email: r.email,
      phone: r.phone,
      grandTotalCents,
      giftCardTotalCents,
      toTransferCents: Math.max(0, grandTotalCents - giftCardTotalCents),
      createdAt: r.createdAt,
      placedAt: r.placedAt,
      expiresAt: r.expiresAt,
    };
  });
}

/**
 * Obtiene variantes con stock agotado o bajo en productos activos.
 * Solo variantes activas con seguimiento de stock y sin backorder.
 * Ordenadas con agotadas primero (stock_available asc).
 */
export async function getLowStockVariants(
  options: { db?: Db; limit?: number } = {},
): Promise<LowStockVariantItem[]> {
  const db = options.db ?? getDb();
  const limit = options.limit ?? 8;

  const rows = await db
    .select({
      productId: products.id,
      productTitle: products.title,
      variantId: variants.id,
      variantTitle: variants.title,
      stockAvailable: inventory.stock_available,
      lowStockThreshold: inventory.low_stock_threshold,
    })
    .from(variants)
    .innerJoin(products, eq(variants.product_id, products.id))
    .innerJoin(inventory, eq(variants.id, inventory.variant_id))
    .where(
      and(
        eq(products.status, "active"),
        eq(variants.status, "active"),
        eq(variants.track_inventory, true),
        eq(variants.allow_backorder, false),
        sql`${inventory.stock_available} <= ${inventory.low_stock_threshold}`,
      ),
    )
    .orderBy(
      asc(inventory.stock_available),
      asc(products.title),
      asc(variants.title),
    )
    .limit(limit);

  return rows.map((r) => {
    const stockAvailable = Number(r.stockAvailable ?? 0);
    return {
      productId: r.productId,
      productTitle: r.productTitle,
      variantId: r.variantId,
      variantTitle: r.variantTitle,
      stockAvailable,
      lowStockThreshold: Number(r.lowStockThreshold ?? 0),
      isSoldOut: stockAvailable <= 0,
    };
  });
}

/**
 * Métricas de ventas pagadas (hoy en Sídney y últimos 7 días) y catálogo activo.
 */
export async function getDashboardMetrics(
  options: { db?: Db } = {},
): Promise<DashboardMetrics> {
  const db = options.db ?? getDb();

  const [row] = await db
    .select({
      todaySalesCents: sql<number>`coalesce(sum(case when ${orders.payment_status} = 'paid' and (coalesce(${orders.placed_at}, ${orders.created_at}) at time zone 'Australia/Sydney')::date = (now() at time zone 'Australia/Sydney')::date then ${orders.grand_total_cents} else 0 end), 0)::int`,
      last7DaysSalesCents: sql<number>`coalesce(sum(case when ${orders.payment_status} = 'paid' and coalesce(${orders.placed_at}, ${orders.created_at}) >= now() - interval '7 days' then ${orders.grand_total_cents} else 0 end), 0)::int`,
      activeProductsCount: sql<number>`(select count(*)::int from ${products} where ${products.status} = 'active')`,
    })
    .from(orders);

  return {
    todaySalesCents: Number(row?.todaySalesCents ?? 0),
    last7DaysSalesCents: Number(row?.last7DaysSalesCents ?? 0),
    activeProductsCount: Number(row?.activeProductsCount ?? 0),
  };
}

/**
 * Carga todo el conjunto de datos para el dashboard en paralelo (máx. 4 queries, sin N+1).
 */
export async function getAdminDashboardData(
  options: { db?: Db } = {},
): Promise<AdminDashboardData> {
  const db = options.db ?? getDb();

  const [pendingOrdersCount, pendingOrders, lowStockVariants, metrics] =
    await Promise.all([
      getPendingOrdersCount(db),
      getPendingOrders({ db, limit: 5 }),
      getLowStockVariants({ db, limit: 8 }),
      getDashboardMetrics({ db }),
    ]);

  return {
    pendingOrdersCount,
    pendingOrders,
    lowStockVariants,
    metrics,
  };
}
