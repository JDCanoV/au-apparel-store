import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Espejo tipado en Drizzle del esquema SQL (supabase/migrations/0001_init.sql).
 * La FUENTE DE VERDAD es el SQL de supabase/ (funciones, RLS, triggers).
 * Si la DB cambia, regenerar con:  npm run db:pull
 */

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ---------------------------------------------------------------------
// Configuración de tienda (datos legales AU)
// ---------------------------------------------------------------------
export const storeSettings = pgTable(
  "store_settings",
  {
    id: boolean("id").primaryKey().default(true),
    legal_name: text("legal_name").notNull(),
    abn: text("abn"),
    acn: text("acn"),
    gst_rate: numeric("gst_rate", { precision: 5, scale: 4 }).notNull().default("0.1000"),
    gst_registered: boolean("gst_registered").notNull().default(false),
    currency: char("currency", { length: 3 }).notNull().default("AUD"),
    free_shipping_threshold_cents: integer("free_shipping_threshold_cents"),
    standard_return_window_days: integer("standard_return_window_days").notNull().default(30),
    support_email: text("support_email").notNull(),
    bank_account_name: text("bank_account_name"),
    bank_bsb: text("bank_bsb"),
    bank_account_number: text("bank_account_number"),
    bank_payid: text("bank_payid"),
    bank_transfer_instructions: text("bank_transfer_instructions"),
    whatsapp_number: text("whatsapp_number"),
    pickup_address: text("pickup_address"),
    updated_at: updatedAt(),
  },
  (t) => [
    check("store_settings_singleton", sql`${t.id}`),
    check(
      "store_settings_bank_bsb_check",
      sql`${t.bank_bsb} is null or ${t.bank_bsb} ~ '^\\d{6}$'`,
    ),
    check(
      "store_settings_whatsapp_check",
      sql`${t.whatsapp_number} is null or ${t.whatsapp_number} ~ '^\\+[1-9]\\d{6,14}$'`,
    ),
  ],
);

// ---------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parent_id: uuid("parent_id").references((): AnyPgColumn => categories.id, {
      onDelete: "set null",
    }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    name_es: text("name_es"),
    description: text("description"),
    position: integer("position").notNull().default(0),
    is_active: boolean("is_active").notNull().default(true),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("categories_parent_idx").on(t.parent_id)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    vendor: text("vendor"),
    product_type: text("product_type").default("apparel"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    status: text("status").notNull().default("draft"),
    seo_title: text("seo_title"),
    seo_description: text("seo_description"),
    published_at: timestamp("published_at", { withTimezone: true }),
    search_document: tsvector("search_document").generatedAlwaysAs(
      sql`to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(vendor,'') || ' ' || coalesce(description,''))`,
    ),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("products_search_idx").using("gin", t.search_document),
    index("products_tags_idx").using("gin", t.tags),
    check(
      "products_status_check",
      sql`${t.status} in ('draft','active','archived')`,
    ),
  ],
);

export const productOptions = pgTable(
  "product_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    product_id: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [uniqueIndex("product_options_product_name_key").on(t.product_id, t.name)],
);

export const productOptionValues = pgTable(
  "product_option_values",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    option_id: uuid("option_id")
      .notNull()
      .references(() => productOptions.id, { onDelete: "cascade" }),
    value: text("value").notNull(),
    position: integer("position").notNull().default(0),
    swatch_hex: text("swatch_hex"),
  },
  (t) => [
    uniqueIndex("product_option_values_option_value_key").on(t.option_id, t.value),
    check(
      "product_option_values_swatch_hex_check",
      sql`${t.swatch_hex} is null or ${t.swatch_hex} ~ '^#[0-9A-F]{6}$'`,
    ),
  ],
);

export const variants = pgTable(
  "variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    product_id: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    title: text("title").notNull(),
    price_cents: integer("price_cents").notNull(),
    compare_at_price_cents: integer("compare_at_price_cents"),
    cost_cents: integer("cost_cents"),
    barcode: text("barcode"),
    weight_grams: integer("weight_grams"),
    requires_shipping: boolean("requires_shipping").notNull().default(true),
    track_inventory: boolean("track_inventory").notNull().default(true),
    allow_backorder: boolean("allow_backorder").notNull().default(false),
    status: text("status").notNull().default("active"),
    position: integer("position").notNull().default(0),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("variants_product_idx").on(t.product_id),
    check("variants_price_nonneg", sql`${t.price_cents} >= 0`),
    check("variants_status_check", sql`${t.status} in ('active','archived')`),
  ],
);

export const variantOptionValues = pgTable(
  "variant_option_values",
  {
    variant_id: uuid("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    option_value_id: uuid("option_value_id")
      .notNull()
      .references(() => productOptionValues.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.variant_id, t.option_value_id] })],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    product_id: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variant_id: uuid("variant_id").references(() => variants.id, {
      onDelete: "set null",
    }),
    color_value_id: uuid("color_value_id").references(() => productOptionValues.id, {
      onDelete: "set null",
    }),
    storage_path: text("storage_path").notNull(),
    alt_text: text("alt_text"),
    position: integer("position").notNull().default(0),
    created_at: createdAt(),
  },
  (t) => [
    index("product_images_product_idx").on(t.product_id, t.position),
    index("product_images_color_value_idx").on(t.color_value_id),
  ],
);

export const productCategories = pgTable(
  "product_categories",
  {
    product_id: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    category_id: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.product_id, t.category_id] })],
);

// ---------------------------------------------------------------------
// Inventario
// ---------------------------------------------------------------------
export const inventory = pgTable(
  "inventory",
  {
    variant_id: uuid("variant_id")
      .primaryKey()
      .references(() => variants.id, { onDelete: "cascade" }),
    stock_on_hand: integer("stock_on_hand").notNull().default(0),
    stock_reserved: integer("stock_reserved").notNull().default(0),
    stock_available: integer("stock_available").generatedAlwaysAs(
      sql`stock_on_hand - stock_reserved`,
    ),
    low_stock_threshold: integer("low_stock_threshold").notNull().default(2),
    updated_at: updatedAt(),
  },
  (t) => [
    check("inventory_no_overreserve", sql`${t.stock_reserved} <= ${t.stock_on_hand}`),
  ],
);

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    variant_id: uuid("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    reference_type: text("reference_type"),
    reference_id: uuid("reference_id"),
    note: text("note"),
    created_by: uuid("created_by"),
    created_at: createdAt(),
  },
  (t) => [index("inventory_movements_variant_idx").on(t.variant_id, t.created_at.desc())],
);

// ---------------------------------------------------------------------
// Clientes y direcciones
// ---------------------------------------------------------------------
export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id").unique(), // FK a auth.users (Supabase)
    email: text("email").notNull(),
    first_name: text("first_name"),
    last_name: text("last_name"),
    phone: text("phone"),
    accepts_marketing: boolean("accepts_marketing").notNull().default(false),
    notes: text("notes"),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("customers_email_lower_idx").on(sql`lower(${t.email})`)],
);

export const customerAddresses = pgTable(
  "customer_addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customer_id: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    label: text("label"),
    first_name: text("first_name").notNull(),
    last_name: text("last_name").notNull(),
    company: text("company"),
    line1: text("line1").notNull(),
    line2: text("line2"),
    suburb: text("suburb").notNull(),
    state: text("state").notNull(),
    postcode: text("postcode").notNull(),
    country: char("country", { length: 2 }).notNull().default("AU"),
    phone: text("phone"),
    is_default_shipping: boolean("is_default_shipping").notNull().default(false),
    is_default_billing: boolean("is_default_billing").notNull().default(false),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("customer_addresses_customer_idx").on(t.customer_id)],
);

// ---------------------------------------------------------------------
// Carrito
// ---------------------------------------------------------------------
export const carts = pgTable(
  "carts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique().default(sql`gen_random_uuid()::text`),
    customer_id: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("active"),
    currency: char("currency", { length: 3 }).notNull().default("AUD"),
    expires_at: timestamp("expires_at", { withTimezone: true }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    check(
      "carts_status_check",
      sql`${t.status} in ('active','converted','abandoned','expired')`,
    ),
  ],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cart_id: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variant_id: uuid("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    unit_price_cents: integer("unit_price_cents").notNull(),
    added_at: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("cart_items_cart_variant_key").on(t.cart_id, t.variant_id),
    check("cart_items_quantity_check", sql`${t.quantity} between 1 and 20`),
  ],
);

// ---------------------------------------------------------------------
// Descuentos
// ---------------------------------------------------------------------
export const discountCodes = pgTable(
  "discount_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    kind: text("kind").notNull(),
    value: integer("value").notNull().default(0),
    min_subtotal_cents: integer("min_subtotal_cents").notNull().default(0),
    max_uses: integer("max_uses"),
    used_count: integer("used_count").notNull().default(0),
    starts_at: timestamp("starts_at", { withTimezone: true }),
    ends_at: timestamp("ends_at", { withTimezone: true }),
    is_active: boolean("is_active").notNull().default(true),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("discount_codes_code_upper_idx").on(sql`upper(${t.code})`)],
);

// ---------------------------------------------------------------------
// Zonas de envío
// ---------------------------------------------------------------------
export const shippingZones = pgTable(
  "shipping_zones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    countries: char("countries", { length: 2 })
      .array()
      .notNull()
      .default(sql`'{}'::char(2)[]`),
    is_rest_of_world: boolean("is_rest_of_world").notNull().default(false),
    standard_cents: integer("standard_cents").notNull(),
    express_cents: integer("express_cents"),
    free_threshold_cents: integer("free_threshold_cents"),
    is_active: boolean("is_active").notNull().default(true),
    position: integer("position").notNull().default(0),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("shipping_zones_rest_of_world_idx")
      .on(t.is_rest_of_world)
      .where(sql`${t.is_rest_of_world} = true`),
    check("shipping_zones_standard_cents_nonneg", sql`${t.standard_cents} >= 0`),
    check(
      "shipping_zones_express_cents_check",
      sql`${t.express_cents} is null or ${t.express_cents} >= 0`,
    ),
    check(
      "shipping_zones_free_threshold_check",
      sql`${t.free_threshold_cents} is null or ${t.free_threshold_cents} >= 0`,
    ),
  ],
);

// ---------------------------------------------------------------------
// Órdenes
// ---------------------------------------------------------------------
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_number: bigint("order_number", { mode: "number" })
      .generatedAlwaysAsIdentity({ startWith: 1000 })
      .unique(),
    order_ref: text("order_ref").generatedAlwaysAs(
      sql`'AU-' || lpad(order_number::text, 6, '0')`,
    ),
    customer_id: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    email: text("email"),
    customer_name: text("customer_name"),
    phone: text("phone"),
    currency: char("currency", { length: 3 }).notNull().default("AUD"),
    payment_method: text("payment_method").notNull().default("bank_transfer"),
    payment_status: text("payment_status").notNull().default("pending"),
    fulfillment_status: text("fulfillment_status").notNull().default("unfulfilled"),
    shipping_zone_id: uuid("shipping_zone_id").references(() => shippingZones.id, {
      onDelete: "set null",
    }),
    subtotal_cents: integer("subtotal_cents").notNull().default(0),
    discount_total_cents: integer("discount_total_cents").notNull().default(0),
    shipping_total_cents: integer("shipping_total_cents").notNull().default(0),
    gst_total_cents: integer("gst_total_cents").notNull().default(0),
    grand_total_cents: integer("grand_total_cents").notNull().default(0),
    gift_card_total_cents: integer("gift_card_total_cents").notNull().default(0),
    amount_refunded_cents: integer("amount_refunded_cents").notNull().default(0),
    discount_code: text("discount_code"),
    shipping_method: text("shipping_method"),
    stripe_checkout_session_id: text("stripe_checkout_session_id").unique(),
    stripe_payment_intent_id: text("stripe_payment_intent_id"),
    customer_note: text("customer_note"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    placed_at: timestamp("placed_at", { withTimezone: true }),
    expires_at: timestamp("expires_at", { withTimezone: true }),
    cancelled_at: timestamp("cancelled_at", { withTimezone: true }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("orders_customer_idx").on(t.customer_id),
    index("orders_created_idx").on(t.created_at.desc()),
    index("orders_expires_at_pending_idx")
      .on(t.expires_at)
      .where(sql`${t.payment_status} = 'pending'`),
    check(
      "orders_payment_method_check",
      sql`${t.payment_method} in ('bank_transfer','stripe','gift_card')`,
    ),
    check(
      "orders_gift_card_total_cents_nonneg",
      sql`${t.gift_card_total_cents} >= 0`,
    ),
    check(
      "orders_gift_card_lte_grand_total",
      sql`${t.gift_card_total_cents} <= ${t.grand_total_cents}`,
    ),
    check(
      "orders_payment_status_check",
      sql`${t.payment_status} in ('pending','paid','partially_refunded','refunded','failed','cancelled')`,
    ),
    check(
      "orders_fulfillment_status_check",
      sql`${t.fulfillment_status} in ('unfulfilled','partially_fulfilled','fulfilled')`,
    ),
    check(
      "orders_shipping_method_check",
      sql`${t.shipping_method} is null or ${t.shipping_method} in ('standard','express','pickup')`,
    ),
    check(
      "orders_totals_match",
      sql`${t.grand_total_cents} = ${t.subtotal_cents} - ${t.discount_total_cents} + ${t.shipping_total_cents}`,
    ),
  ],
);

export const orderAddresses = pgTable(
  "order_addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_id: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    first_name: text("first_name").notNull(),
    last_name: text("last_name"),
    company: text("company"),
    line1: text("line1").notNull(),
    line2: text("line2"),
    suburb: text("suburb"),
    city: text("city"),
    state: text("state"),
    postcode: text("postcode"),
    country: char("country", { length: 2 }).notNull().default("AU"),
    phone: text("phone"),
  },
  (t) => [
    uniqueIndex("order_addresses_order_kind_key").on(t.order_id, t.kind),
    check(
      "order_addresses_au_address_check",
      sql`${t.country} <> 'AU' or (${t.postcode} is not null and ${t.postcode} ~ '^\\d{4}$' and (${t.state} is null or ${t.state} in ('NSW','VIC','QLD','WA','SA','TAS','ACT','NT')))`,
    ),
    check(
      "order_addresses_suburb_or_city_check",
      sql`${t.suburb} is not null or ${t.city} is not null`,
    ),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_id: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    product_id: uuid("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    variant_id: uuid("variant_id").references(() => variants.id, {
      onDelete: "set null",
    }),
    product_title: text("product_title").notNull(),
    variant_title: text("variant_title").notNull(),
    sku: text("sku").notNull(),
    unit_price_cents: integer("unit_price_cents").notNull(),
    quantity: integer("quantity").notNull(),
    line_subtotal_cents: integer("line_subtotal_cents").notNull(),
    line_discount_cents: integer("line_discount_cents").notNull().default(0),
    line_gst_cents: integer("line_gst_cents").notNull().default(0),
    line_total_cents: integer("line_total_cents").notNull(),
    quantity_fulfilled: integer("quantity_fulfilled").notNull().default(0),
    quantity_refunded: integer("quantity_refunded").notNull().default(0),
    weight_grams: integer("weight_grams"),
    created_at: createdAt(),
  },
  (t) => [index("order_items_order_idx").on(t.order_id)],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    order_id: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    event_type: text("event_type").notNull(),
    message: text("message"),
    created_by: text("created_by").notNull().default("system"),
    created_at: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.order_id, t.created_at)],
);

// ---------------------------------------------------------------------
// Fulfillment (envíos parciales)
// ---------------------------------------------------------------------
export const fulfillments = pgTable(
  "fulfillments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_id: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    carrier: text("carrier"),
    service: text("service"),
    tracking_number: text("tracking_number"),
    tracking_url: text("tracking_url"),
    label_path: text("label_path"),
    shipped_at: timestamp("shipped_at", { withTimezone: true }),
    delivered_at: timestamp("delivered_at", { withTimezone: true }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("fulfillments_order_idx").on(t.order_id)],
);

export const fulfillmentItems = pgTable(
  "fulfillment_items",
  {
    fulfillment_id: uuid("fulfillment_id")
      .notNull()
      .references(() => fulfillments.id, { onDelete: "cascade" }),
    order_item_id: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.fulfillment_id, t.order_item_id] })],
);

// ---------------------------------------------------------------------
// Pagos y reembolsos
// ---------------------------------------------------------------------
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_id: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("stripe"),
    stripe_payment_intent_id: text("stripe_payment_intent_id").unique(),
    stripe_charge_id: text("stripe_charge_id"),
    method: text("method"),
    method_brand: text("method_brand"),
    amount_cents: integer("amount_cents").notNull(),
    fee_cents: integer("fee_cents"),
    status: text("status").notNull(),
    amount_refunded_cents: integer("amount_refunded_cents").notNull().default(0),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    transfer_reference: text("transfer_reference"),
    confirmed_by: uuid("confirmed_by"),
    confirmed_at: timestamp("confirmed_at", { withTimezone: true }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("payments_order_idx").on(t.order_id),
    check(
      "payments_provider_check",
      sql`${t.provider} in ('stripe','bank_transfer','other','gift_card')`,
    ),
    check(
      "payments_method_check",
      sql`${t.method} in ('card','afterpay_clearpay','zip','link','bank_transfer','other','gift_card')`,
    ),
  ],
);

export const refunds = pgTable("refunds", {
  id: uuid("id").primaryKey().defaultRandom(),
  payment_id: uuid("payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  order_id: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  stripe_refund_id: text("stripe_refund_id").unique(),
  amount_cents: integer("amount_cents").notNull(),
  reason: text("reason"),
  status: text("status").notNull().default("pending"),
  created_at: createdAt(),
});

// ---------------------------------------------------------------------
// Devoluciones
// ---------------------------------------------------------------------
export const returns = pgTable(
  "returns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_id: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    customer_id: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("requested"),
    reason: text("reason"),
    admin_note: text("admin_note"),
    requested_at: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    approved_at: timestamp("approved_at", { withTimezone: true }),
    received_at: timestamp("received_at", { withTimezone: true }),
    refunded_at: timestamp("refunded_at", { withTimezone: true }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("returns_order_idx").on(t.order_id)],
);

export const returnItems = pgTable("return_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  return_id: uuid("return_id")
    .notNull()
    .references(() => returns.id, { onDelete: "cascade" }),
  order_item_id: uuid("order_item_id")
    .notNull()
    .references(() => orderItems.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  reason: text("reason"),
  condition: text("condition"),
  restock: boolean("restock").notNull().default(true),
  refund_amount_cents: integer("refund_amount_cents").notNull().default(0),
  created_at: createdAt(),
});

// ---------------------------------------------------------------------
// Reservas de stock (holds con TTL)
// ---------------------------------------------------------------------
export const stockReservations = pgTable(
  "stock_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    variant_id: uuid("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    cart_id: uuid("cart_id").references(() => carts.id, { onDelete: "set null" }),
    order_id: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    stripe_checkout_session_id: text("stripe_checkout_session_id"),
    quantity: integer("quantity").notNull(),
    status: text("status").notNull().default("active"),
    expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
    completed_at: timestamp("completed_at", { withTimezone: true }),
    created_at: createdAt(),
  },
  (t) => [
    index("stock_reservations_session_idx").on(t.stripe_checkout_session_id),
    check(
      "stock_reservations_status_check",
      sql`${t.status} in ('active','completed','released','expired')`,
    ),
  ],
);

// ---------------------------------------------------------------------
// Webhooks (idempotencia)
// ---------------------------------------------------------------------
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    provider: text("provider").notNull().default("stripe"),
    event_id: text("event_id").notNull(),
    event_type: text("event_type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").notNull().default("received"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    received_at: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processed_at: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("webhook_events_provider_event_key").on(t.provider, t.event_id)],
);

// ---------------------------------------------------------------------
// Tarjetas de regalo (gift cards)
// ---------------------------------------------------------------------
export const giftCards = pgTable(
  "gift_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    initial_cents: integer("initial_cents").notNull(),
    balance_cents: integer("balance_cents").notNull(),
    reserved_cents: integer("reserved_cents").notNull().default(0),
    currency: char("currency", { length: 3 }).notNull().default("AUD"),
    status: text("status").notNull().default("active"),
    issued_at: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
    recipient_name: text("recipient_name"),
    recipient_contact: text("recipient_contact"),
    note: text("note"),
    issued_by: uuid("issued_by"),
    voided_at: timestamp("voided_at", { withTimezone: true }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("gift_cards_status_idx").on(t.status),
    index("gift_cards_expires_at_idx").on(t.expires_at),
    check(
      "gift_cards_code_format",
      sql`${t.code} ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$'`,
    ),
    check("gift_cards_initial_cents_pos", sql`${t.initial_cents} > 0`),
    check("gift_cards_balance_cents_nonneg", sql`${t.balance_cents} >= 0`),
    check("gift_cards_reserved_cents_nonneg", sql`${t.reserved_cents} >= 0`),
    check("gift_cards_reserved_lte_balance", sql`${t.reserved_cents} <= ${t.balance_cents}`),
    check("gift_cards_balance_lte_initial", sql`${t.balance_cents} <= ${t.initial_cents}`),
    check("gift_cards_status_check", sql`${t.status} in ('active','void')`),
    check(
      "gift_cards_expiry_min_3_years",
      sql`${t.expires_at} >= ${t.issued_at} + interval '3 years'`,
    ),
  ],
);

export const giftCardHolds = pgTable(
  "gift_card_holds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gift_card_id: uuid("gift_card_id")
      .notNull()
      .references(() => giftCards.id, { onDelete: "restrict" }),
    order_id: uuid("order_id")
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    amount_cents: integer("amount_cents").notNull(),
    status: text("status").notNull().default("active"),
    created_at: createdAt(),
    resolved_at: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    index("gift_card_holds_gift_card_status_idx").on(t.gift_card_id, t.status),
    index("gift_card_holds_order_idx").on(t.order_id),
    check("gift_card_holds_amount_cents_pos", sql`${t.amount_cents} > 0`),
    check(
      "gift_card_holds_status_check",
      sql`${t.status} in ('active','captured','released')`,
    ),
  ],
);

export const giftCardTransactions = pgTable(
  "gift_card_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gift_card_id: uuid("gift_card_id")
      .notNull()
      .references(() => giftCards.id, { onDelete: "restrict" }),
    order_id: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    amount_cents: integer("amount_cents").notNull(),
    balance_after_cents: integer("balance_after_cents").notNull(),
    note: text("note"),
    created_by: text("created_by").notNull().default("system"),
    created_at: createdAt(),
  },
  (t) => [
    index("gift_card_transactions_card_idx").on(t.gift_card_id, t.created_at.desc()),
    index("gift_card_transactions_order_idx").on(t.order_id),
    check(
      "gift_card_transactions_type_check",
      sql`${t.type} in ('issue','hold','capture','release','void')`,
    ),
    check(
      "gift_card_transactions_balance_after_cents_nonneg",
      sql`${t.balance_after_cents} >= 0`,
    ),
  ],
);

// ---------------------------------------------------------------------
// Tipos inferidos
// ---------------------------------------------------------------------
export type Category = typeof categories.$inferSelect;
export type ProductCategory = typeof productCategories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Variant = typeof variants.$inferSelect;
export type Inventory = typeof inventory.$inferSelect;
export type Cart = typeof carts.$inferSelect;
export type CartItem = typeof cartItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type StockReservation = typeof stockReservations.$inferSelect;
export type WebhookEvent = typeof webhookEvents.$inferSelect;
export type ShippingZone = typeof shippingZones.$inferSelect;
export type StoreSettings = typeof storeSettings.$inferSelect;
export type GiftCard = typeof giftCards.$inferSelect;
export type GiftCardHold = typeof giftCardHolds.$inferSelect;
export type GiftCardTransaction = typeof giftCardTransactions.$inferSelect;
export type ProductOption = typeof productOptions.$inferSelect;
export type ProductOptionValue = typeof productOptionValues.$inferSelect;
export type ProductImage = typeof productImages.$inferSelect;
export type VariantOptionValue = typeof variantOptionValues.$inferSelect;
