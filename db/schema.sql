-- =====================================================================
--  E-COMMERCE DE INDUMENTARIA - ESQUEMA POSTGRESQL 15+
--  Mercado: Australia | Moneda: AUD | Precios con GST (10%) incluido
--  Stack objetivo: Supabase (Postgres) + Next.js + Stripe Checkout
--
--  Convenciones:
--   * PK UUID (gen_random_uuid). Ordenes ademas tienen numero legible.
--   * TODO monto en centavos enteros (integer). Nunca floats.
--   * Precios SIEMPRE GST-inclusivo (obligacion ACCC en Australia).
--   * Estados como TEXT + CHECK (mas simples de migrar que ENUMs).
--   * updated_at gestionado por trigger.
--   * RLS habilitado en todo; escrituras solo via service_role (servidor).
--
--  NOTA: script pensado para base de datos Supabase NUEVA.
--        GRANT y policies con auth.uid() son especificas de Supabase
--        (roles anon/authenticated/service_role). En Postgres puro:
--        eliminar los GRANT a service_role y las policies con auth.uid().
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 0. UTILIDADES
-- ---------------------------------------------------------------------

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. CONFIGURACION DE LA TIENDA (datos legales AU: ABN, GST)
-- ---------------------------------------------------------------------

create table store_settings (
  id                           boolean primary key default true check (id),
  legal_name                   text not null,
  abn                          text check (abn ~ '^\d{11}$'),  -- opcional desde 0012
  acn                          text check (acn ~ '^\d{9}$'),
  gst_rate                     numeric(5,4) not null default 0.1000,
  gst_registered               boolean not null default false,  -- desde 0013
  currency                     char(3) not null default 'AUD',
  free_shipping_threshold_cents integer,
  standard_return_window_days  integer not null default 14,  -- 14 desde 0014
  support_email                text not null,
  updated_at                   timestamptz not null default now()
);

-- insert into store_settings (legal_name, abn, support_email)
-- values ('Mi Marca Pty Ltd', '12345678901', 'hola@mimarca.com.au');

-- ---------------------------------------------------------------------
-- 2. CATALOGO: CATEGORIAS Y PRODUCTOS
-- ---------------------------------------------------------------------

create table categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references categories(id) on delete set null,
  slug        text not null unique,
  name        text not null,
  name_es     text,
  description text,
  position    integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table products (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  title            text not null,
  description      text,
  vendor           text,
  product_type     text default 'apparel',
  tags             text[] not null default '{}',
  status           text not null default 'draft'
                     check (status in ('draft','active','archived')),
  seo_title        text,
  seo_description  text,
  published_at     timestamptz,
  -- busqueda full-text nativa; migrar a Meilisearch/Typesense si escala
  search_document  tsvector generated always as (
                     to_tsvector('simple',
                       coalesce(title,'') || ' ' || coalesce(vendor,'') || ' ' ||
                       coalesce(description,''))
                   ) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Opciones tipo Shopify: "Talla" y "Color" como filas, no como columnas.
-- Permite N opciones por producto sin migrar el esquema.
create table product_options (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  name       text not null,
  position   integer not null default 0,
  unique (product_id, name)
);

create table product_option_values (
  id        uuid primary key default gen_random_uuid(),
  option_id uuid not null references product_options(id) on delete cascade,
  value     text not null,
  position  integer not null default 0,
  unique (option_id, value)
);

create table variants (
  id                     uuid primary key default gen_random_uuid(),
  product_id             uuid not null references products(id) on delete cascade,
  sku                    text not null unique,
  title                  text not null,          -- ej: "Negro / M" (generado por la app)
  price_cents            integer not null check (price_cents >= 0),
  compare_at_price_cents integer
                           check (compare_at_price_cents is null
                                  or compare_at_price_cents >= price_cents),
  cost_cents             integer check (cost_cents >= 0),   -- costo interno (margen)
  barcode                text,                   -- GTIN/EAN si existe
  weight_grams           integer check (weight_grams is null or weight_grams >= 0),
  requires_shipping      boolean not null default true,
  track_inventory        boolean not null default true,
  allow_backorder        boolean not null default false,
  status                 text not null default 'active'
                           check (status in ('active','archived')),
  position               integer not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index variants_product_idx on variants (product_id);

-- mapea cada variante con sus valores de opcion (M + Negro)
create table variant_option_values (
  variant_id      uuid not null references variants(id) on delete cascade,
  option_value_id uuid not null references product_option_values(id) on delete cascade,
  primary key (variant_id, option_value_id)
);

create table product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references products(id) on delete cascade,
  variant_id   uuid references variants(id) on delete set null,  -- imagen por color
  storage_path text not null,                    -- path en Supabase Storage
  alt_text     text,
  position     integer not null default 0,
  created_at   timestamptz not null default now()
);

create table product_categories (
  product_id  uuid not null references products(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  primary key (product_id, category_id)
);

-- ---------------------------------------------------------------------
-- 3. INVENTARIO (por variante) + LEDGER DE MOVIMIENTOS
-- ---------------------------------------------------------------------

create table inventory (
  variant_id          uuid primary key references variants(id) on delete cascade,
  stock_on_hand       integer not null default 0 check (stock_on_hand >= 0),
  stock_reserved      integer not null default 0 check (stock_reserved >= 0),
  stock_available     integer generated always as (stock_on_hand - stock_reserved) stored,
  low_stock_threshold integer not null default 2 check (low_stock_threshold >= 0),
  updated_at          timestamptz not null default now(),
  constraint inventory_no_overreserve check (stock_reserved <= stock_on_hand)
);

-- Auditoria: todo cambio de stock_on_hand queda registrado aqui.
create table inventory_movements (
  id             bigint generated always as identity primary key,
  variant_id     uuid not null references variants(id) on delete cascade,
  delta          integer not null check (delta <> 0),
  reason         text not null check (reason in
                   ('sale','return','restock','adjustment','damage','cancel')),
  reference_type text,          -- 'order' | 'return' | 'stock_reservation' | 'manual'
  reference_id   uuid,
  note           text,
  created_by     uuid,          -- usuario admin (auth.users.id)
  created_at     timestamptz not null default now()
);

create index inventory_movements_variant_idx
  on inventory_movements (variant_id, created_at desc);

-- ---------------------------------------------------------------------
-- 4. CLIENTES Y DIRECCIONES
-- ---------------------------------------------------------------------

create table customers (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid unique references auth.users(id) on delete set null, -- Supabase Auth (opcional)
  email            text not null,
  first_name       text,
  last_name        text,
  phone            text,
  accepts_marketing boolean not null default false,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index customers_email_lower_idx on customers (lower(email));

create table customer_addresses (
  id                   uuid primary key default gen_random_uuid(),
  customer_id          uuid not null references customers(id) on delete cascade,
  label                text,
  first_name           text not null,
  last_name            text not null,
  company              text,
  line1                text not null,
  line2                text,
  suburb               text not null,
  state                text not null check (state in
                         ('NSW','VIC','QLD','WA','SA','TAS','ACT','NT')),
  postcode             text not null check (postcode ~ '^\d{4}$'),
  country              char(2) not null default 'AU',
  phone                text,
  is_default_shipping  boolean not null default false,
  is_default_billing   boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. CARRITO (server-side, persistente para recuperacion de abandonos)
-- ---------------------------------------------------------------------

create table carts (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique default gen_random_uuid()::text,  -- cookie/token anonimo
  customer_id uuid references customers(id) on delete set null,
  status      text not null default 'active'
                check (status in ('active','converted','abandoned','expired')),
  currency    char(3) not null default 'AUD',
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table cart_items (
  id               uuid primary key default gen_random_uuid(),
  cart_id          uuid not null references carts(id) on delete cascade,
  variant_id       uuid not null references variants(id) on delete cascade,
  quantity         integer not null check (quantity > 0 and quantity <= 20),
  unit_price_cents integer not null check (unit_price_cents >= 0),  -- cache; recalcular en checkout
  added_at         timestamptz not null default now(),
  unique (cart_id, variant_id)
);

-- ---------------------------------------------------------------------
-- 6. CODIGOS DE DESCUENTO
-- ---------------------------------------------------------------------

create table discount_codes (
  id                uuid primary key default gen_random_uuid(),
  code              text not null,
  kind              text not null check (kind in
                      ('percentage','fixed_amount','free_shipping')),
  value             integer not null default 0 check (value >= 0),
  min_subtotal_cents integer not null default 0 check (min_subtotal_cents >= 0),
  max_uses          integer check (max_uses is null or max_uses > 0),
  used_count        integer not null default 0 check (used_count >= 0),
  starts_at         timestamptz,
  ends_at           timestamptz,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint discount_value_valid check (
    (kind = 'percentage'   and value between 1 and 100) or
    (kind = 'fixed_amount' and value > 0) or
    (kind = 'free_shipping')
  )
);

create unique index discount_codes_code_upper_idx on discount_codes (upper(code));

-- ---------------------------------------------------------------------
-- 7. ORDENES
--    payment_status:    estado del dinero (fuente: Stripe/webhooks)
--    fulfillment_status: estado logistico (fuente: admin)
--    gst_total_cents:  porcion de GST incluida en grand_total (total/11)
-- ---------------------------------------------------------------------

create table orders (
  id                        uuid primary key default gen_random_uuid(),
  order_number              bigint generated always as identity (start with 1000),
  order_ref                 text generated always as
                              ('AU-' || lpad(order_number::text, 6, '0')) stored,
  customer_id               uuid references customers(id) on delete set null,
  email                     text,                    -- guest checkout permitido
  phone                     text,
  currency                  char(3) not null default 'AUD',
  payment_status            text not null default 'pending' check (payment_status in
                              ('pending','paid','partially_refunded','refunded','failed','cancelled')),
  fulfillment_status        text not null default 'unfulfilled' check (fulfillment_status in
                              ('unfulfilled','partially_fulfilled','fulfilled')),
  subtotal_cents            integer not null default 0 check (subtotal_cents >= 0),
  discount_total_cents      integer not null default 0 check (discount_total_cents >= 0),
  shipping_total_cents      integer not null default 0 check (shipping_total_cents >= 0),
  gst_total_cents           integer not null default 0 check (gst_total_cents >= 0),
  grand_total_cents         integer not null default 0 check (grand_total_cents >= 0),
  amount_refunded_cents     integer not null default 0 check (amount_refunded_cents >= 0),
  discount_code             text,
  shipping_method           text check (shipping_method is null or shipping_method in ('standard','express','pickup')),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id  text,
  customer_note             text,
  tags                      text[] not null default '{}',
  placed_at                 timestamptz,             -- cuando se confirmo el pago
  cancelled_at              timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint orders_number_unique unique (order_number),
  constraint orders_totals_match check
    (grand_total_cents = subtotal_cents - discount_total_cents + shipping_total_cents),
  constraint orders_discount_lte_subtotal check (discount_total_cents <= subtotal_cents),
  constraint orders_gst_lte_total check (gst_total_cents <= grand_total_cents),
  constraint orders_refund_lte_total check (amount_refunded_cents <= grand_total_cents)
);

create index orders_customer_idx on orders (customer_id);
create index orders_created_idx on orders (created_at desc);
create index orders_pending_idx on orders (created_at)
  where payment_status = 'pending';

-- snapshot de direcciones al momento de la compra (no referenciar customer_addresses)
create table order_addresses (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(id) on delete cascade,
  kind       text not null check (kind in ('shipping','billing')),
  first_name text not null,
  last_name  text,
  company    text,
  line1      text not null,
  line2      text,
  suburb     text not null,
  state      text not null check (state in
               ('NSW','VIC','QLD','WA','SA','TAS','ACT','NT')),
  postcode   text not null check (postcode ~ '^\d{4}$'),
  country    char(2) not null default 'AU',
  phone      text,
  unique (order_id, kind)
);

-- lineas de la orden: snapshot inmutable de titulo/precio (el catalogo cambia)
create table order_items (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references orders(id) on delete cascade,
  product_id          uuid references products(id) on delete set null,
  variant_id          uuid references variants(id) on delete set null,
  product_title       text not null,
  variant_title       text not null,
  sku                 text not null,
  unit_price_cents    integer not null check (unit_price_cents >= 0),
  quantity            integer not null check (quantity > 0),
  line_subtotal_cents integer not null check (line_subtotal_cents >= 0),
  line_discount_cents integer not null default 0 check (line_discount_cents >= 0),
  line_gst_cents      integer not null default 0 check (line_gst_cents >= 0),
  line_total_cents    integer not null check (line_total_cents >= 0),
  quantity_fulfilled  integer not null default 0
                        check (quantity_fulfilled between 0 and quantity),
  quantity_refunded   integer not null default 0
                        check (quantity_refunded between 0 and quantity),
  weight_grams        integer,
  created_at          timestamptz not null default now()
);

create index order_items_order_idx on order_items (order_id);

-- timeline visible en el admin (pago, envio, notas, cambios de estado)
create table order_events (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references orders(id) on delete cascade,
  event_type text not null,
  message    text,
  created_by text not null default 'system',   -- 'system' | 'admin:<uuid>' | 'customer'
  created_at timestamptz not null default now()
);

create index order_events_order_idx on order_events (order_id, created_at);

-- ---------------------------------------------------------------------
-- 8. FULFILLMENT PARCIAL (critico en moda: envios en varias cajas)
-- ---------------------------------------------------------------------

create table fulfillments (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders(id) on delete cascade,
  status          text not null default 'pending' check (status in
                    ('pending','shipped','delivered','returned','cancelled')),
  carrier         text check (carrier in ('australia_post','sendle','other')),
  service         text,                      -- 'Parcel Post' | 'Express Post' | ...
  tracking_number text,
  tracking_url    text,
  label_path      text,                      -- PDF de etiqueta en Storage
  shipped_at      timestamptz,
  delivered_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table fulfillment_items (
  fulfillment_id uuid not null references fulfillments(id) on delete cascade,
  order_item_id  uuid not null references order_items(id) on delete cascade,
  quantity       integer not null check (quantity > 0),
  primary key (fulfillment_id, order_item_id)
);

-- ---------------------------------------------------------------------
-- 9. PAGOS Y REEMBOLSOS (Stripe)
-- ---------------------------------------------------------------------

create table payments (
  id                     uuid primary key default gen_random_uuid(),
  order_id               uuid not null references orders(id) on delete cascade,
  provider               text not null default 'stripe' check (provider in
                           ('stripe','other')),
  stripe_payment_intent_id text unique,
  stripe_charge_id       text,
  method                 text check (method in
                           ('card','afterpay_clearpay','zip','link','other')),
  method_brand           text,               -- 'visa','mastercard','amex'...
  amount_cents           integer not null check (amount_cents > 0),
  fee_cents              integer check (fee_cents >= 0),   -- segun balance_transaction
  status                 text not null check (status in
                           ('requires_action','processing','succeeded','failed',
                            'partially_refunded','refunded')),
  amount_refunded_cents  integer not null default 0 check (amount_refunded_cents >= 0),
  metadata               jsonb not null default '{}',
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index payments_order_idx on payments (order_id);

create table refunds (
  id               uuid primary key default gen_random_uuid(),
  payment_id       uuid not null references payments(id) on delete cascade,
  order_id         uuid not null references orders(id) on delete cascade,
  stripe_refund_id text unique,
  amount_cents     integer not null check (amount_cents > 0),
  reason           text,               -- 'requested_by_customer' | daño | talla incorrecta...
  status           text not null default 'pending' check (status in
                     ('pending','succeeded','failed')),
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 10. DEVOLUCIONES / CAMBIOS (tasa de retorno en moda: 20-40%)
-- ---------------------------------------------------------------------

create table returns (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references orders(id) on delete cascade,
  customer_id  uuid references customers(id) on delete set null,
  status       text not null default 'requested' check (status in
                 ('requested','approved','rejected','received','refunded','cancelled')),
  reason       text,
  admin_note   text,
  requested_at timestamptz not null default now(),
  approved_at  timestamptz,
  received_at  timestamptz,
  refunded_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table return_items (
  id                  uuid primary key default gen_random_uuid(),
  return_id           uuid not null references returns(id) on delete cascade,
  order_item_id       uuid not null references order_items(id) on delete cascade,
  quantity            integer not null check (quantity > 0),
  reason              text,
  condition           text check (condition in ('new','worn','damaged')),
  restock             boolean not null default true,
  refund_amount_cents integer not null default 0 check (refund_amount_cents >= 0),
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 11. RESERVAS DE STOCK (holds con TTL)
--     Ciclo: active -> completed (pago ok) | released (cancel) | expired (TTL)
-- ---------------------------------------------------------------------

create table stock_reservations (
  id                         uuid primary key default gen_random_uuid(),
  variant_id                 uuid not null references variants(id) on delete cascade,
  cart_id                    uuid references carts(id) on delete set null,
  order_id                   uuid references orders(id) on delete set null,
  stripe_checkout_session_id text,
  quantity                   integer not null check (quantity > 0),
  status                     text not null default 'active' check (status in
                               ('active','completed','released','expired')),
  expires_at                 timestamptz not null,
  completed_at               timestamptz,
  created_at                 timestamptz not null default now()
);

create index stock_reservations_active_idx on stock_reservations (expires_at)
  where status = 'active';
create index stock_reservations_session_idx on stock_reservations (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

-- ---------------------------------------------------------------------
-- 12. WEBHOOKS (idempotencia de eventos Stripe)
-- ---------------------------------------------------------------------

create table webhook_events (
  id           bigint generated always as identity primary key,
  provider     text not null default 'stripe',
  event_id     text not null,
  event_type   text not null,
  payload      jsonb not null,
  status       text not null default 'received' check (status in
                 ('received','processing','processed','ignored','failed')),
  attempts     integer not null default 0,
  error        text,
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_id)
);

-- ---------------------------------------------------------------------
-- 13. INDICES DE BUSQUEDA
-- ---------------------------------------------------------------------

create index products_search_idx on products using gin (search_document);
create index products_tags_idx on products using gin (tags);
create index products_active_idx on products (published_at desc)
  where status = 'active';
create index categories_parent_idx on categories (parent_id);
create index product_images_product_idx on product_images (product_id, position);
create index customer_addresses_customer_idx on customer_addresses (customer_id);
create index carts_customer_idx on carts (customer_id);
create index returns_order_idx on returns (order_id);
create index fulfillments_order_idx on fulfillments (order_id);
create index webhook_events_type_idx on webhook_events (event_type, received_at desc);

-- ---------------------------------------------------------------------
-- 14. TRIGGERS updated_at
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'categories','products','variants','inventory','customers',
    'customer_addresses','carts','discount_codes','orders','fulfillments',
    'payments','returns','store_settings'
  ] loop
    execute format('drop trigger if exists set_updated_at on %I', t);
    execute format(
      'create trigger set_updated_at before update on %I
       for each row execute function set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 15. FUNCIONES DE STOCK (atomicas, SECURITY DEFINER)
--     Se ejecutan SIEMPRE en el servidor (service_role).
--     Evitan el patron race-condition "leer stock -> escribir stock".
-- ---------------------------------------------------------------------

create or replace function reserve_stock(
  p_variant_id uuid,
  p_qty        integer,
  p_expires_at timestamptz default now() + interval '30 minutes',
  p_cart_id    uuid default null,
  p_session_id text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'La cantidad debe ser mayor a cero';
  end if;

  -- UPDATE condicional atomico: solo reserva si hay disponibilidad real
  update inventory
     set stock_reserved = stock_reserved + p_qty
   where variant_id = p_variant_id
     and stock_on_hand - stock_reserved >= p_qty;

  if not found then
    raise exception 'STOCK_INSUFICIENTE' using errcode = 'P0001';
  end if;

  insert into stock_reservations
    (variant_id, quantity, expires_at, cart_id, stripe_checkout_session_id)
  values
    (p_variant_id, p_qty, p_expires_at, p_cart_id, p_session_id)
  returning id into v_id;

  return v_id;
end $$;

-- Convierte la reserva en venta (pago confirmado). Idempotente.
-- Si la reserva ya expiro (ej: Afterpay tardo > TTL), reintenta descontar
-- directo; si no hay stock, lanza excepcion para resolucion manual.
create or replace function commit_stock(p_reservation_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v stock_reservations%rowtype;
begin
  select * into v from stock_reservations
   where id = p_reservation_id for update;

  if not found then
    raise exception 'RESERVA_NO_EXISTE: %', p_reservation_id;
  end if;

  if v.status = 'completed' then
    return 'already_committed';            -- reintento de webhook: no-op
  end if;

  if v.status = 'active' then
    update inventory
       set stock_on_hand = stock_on_hand - v.quantity,
           stock_reserved = stock_reserved - v.quantity
     where variant_id = v.variant_id;
  else
    -- reserva expirada/liberada: descontar stock directamente
    update inventory
       set stock_on_hand = stock_on_hand - v.quantity
     where variant_id = v.variant_id
       and stock_on_hand - stock_reserved >= v.quantity;

    if not found then
      raise exception 'STOCK_AGOTADO_TRAS_PAGO: variant=% reserva=%',
        v.variant_id, v.id using errcode = 'P0002';
    end if;
  end if;

  insert into inventory_movements
    (variant_id, delta, reason, reference_type, reference_id, note)
  values
    (v.variant_id, -v.quantity, 'sale', 'stock_reservation', v.id,
     'Pago confirmado via Stripe');

  update stock_reservations
     set status = 'completed', completed_at = now()
   where id = v.id;

  return 'committed';
end $$;

-- Libera la reserva sin descontar stock. Idempotente.
create or replace function release_stock(
  p_reservation_id uuid,
  p_new_status     text default 'released'
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v stock_reservations%rowtype;
begin
  if p_new_status not in ('released','expired') then
    raise exception 'Estado invalido: %', p_new_status;
  end if;

  select * into v from stock_reservations
   where id = p_reservation_id for update;

  if not found or v.status <> 'active' then
    return;                                -- no-op idempotente
  end if;

  update inventory
     set stock_reserved = stock_reserved - v.quantity
   where variant_id = v.variant_id;

  update stock_reservations
     set status = p_new_status, completed_at = now()
   where id = v.id;
end $$;

-- Ajustes manuales desde el admin (restock, mermas, correcciones).
create or replace function adjust_stock(
  p_variant_id uuid,
  p_delta      integer,
  p_reason     text,
  p_note       text default null,
  p_created_by uuid default null
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_new integer;
begin
  if p_delta = 0 then
    raise exception 'El delta no puede ser cero';
  end if;
  if p_reason not in ('restock','adjustment','damage','return','cancel','sale') then
    raise exception 'Razon invalida: %', p_reason;
  end if;

  update inventory
     set stock_on_hand = stock_on_hand + p_delta
   where variant_id = p_variant_id
     and stock_on_hand + p_delta >= 0
     and stock_reserved <= stock_on_hand + p_delta
  returning stock_on_hand into v_new;

  if not found then
    raise exception 'AJUSTE_INVALIDO: el stock resultante seria negativo o menor a lo reservado (variant=%)', p_variant_id;
  end if;

  insert into inventory_movements
    (variant_id, delta, reason, reference_type, note, created_by)
  values
    (p_variant_id, p_delta, p_reason, 'manual', p_note, p_created_by);

  return v_new;
end $$;

-- Job de limpieza: liberar reservas vencidas. Ejecutar via pg_cron:
--   select cron.schedule('expire-reservations', '*/5 * * * *',
--                        $$select expire_stale_reservations();$$);
create or replace function expire_stale_reservations(p_limit integer default 500)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select id from stock_reservations
     where status = 'active' and expires_at < now()
     order by expires_at
     limit p_limit
  loop
    perform release_stock(r.id, 'expired');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- 16. VISTA DE DISPONIBILIDAD (para storefront y admin)
-- ---------------------------------------------------------------------

create or replace view variant_stock with (security_invoker = true) as
select
  v.id            as variant_id,
  v.product_id,
  v.sku,
  v.status        as variant_status,
  v.price_cents,
  v.allow_backorder,
  v.track_inventory,
  coalesce(i.stock_on_hand, 0)   as stock_on_hand,
  coalesce(i.stock_reserved, 0)  as stock_reserved,
  coalesce(i.stock_available, 0) as stock_available
from variants v
left join inventory i on i.variant_id = v.id;

-- ---------------------------------------------------------------------
-- 17. PERMISOS (Supabase: restringir funciones de stock a service_role)
--     En Postgres puro: eliminar estas lineas.
-- ---------------------------------------------------------------------

revoke all on function reserve_stock(uuid, integer, timestamptz, uuid, text)
  from public, anon, authenticated;
revoke all on function commit_stock(uuid) from public, anon, authenticated;
revoke all on function release_stock(uuid, text) from public, anon, authenticated;
revoke all on function adjust_stock(uuid, integer, text, text, uuid)
  from public, anon, authenticated;
revoke all on function expire_stale_reservations(integer)
  from public, anon, authenticated;

grant execute on function reserve_stock(uuid, integer, timestamptz, uuid, text) to service_role;
grant execute on function commit_stock(uuid) to service_role;
grant execute on function release_stock(uuid, text) to service_role;
grant execute on function adjust_stock(uuid, integer, text, text, uuid) to service_role;
grant execute on function expire_stale_reservations(integer) to service_role;

-- ---------------------------------------------------------------------
-- 18. ROW LEVEL SECURITY
--     Estrategia: lectura publica SOLO del catalogo publicado.
--     Cliente autenticado: lectura de SUS pedidos.
--     Toda escritura pasa por el servidor (service_role evita RLS).
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'store_settings','categories','products','product_options',
    'product_option_values','variants','variant_option_values',
    'product_images','product_categories','inventory','inventory_movements',
    'customers','customer_addresses','carts','cart_items','discount_codes',
    'orders','order_addresses','order_items','order_events','fulfillments',
    'fulfillment_items','payments','refunds','returns','return_items',
    'stock_reservations','webhook_events'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Catalogo publico (solo productos activos y sus hijos)
create policy categories_public_read on categories
  for select to anon, authenticated using (is_active);

create policy products_public_read on products
  for select to anon, authenticated using (status = 'active');

create policy product_options_public_read on product_options
  for select to anon, authenticated using (
    exists (select 1 from products p
             where p.id = product_options.product_id and p.status = 'active'));

create policy product_option_values_public_read on product_option_values
  for select to anon, authenticated using (
    exists (select 1 from product_options o
            join products p on p.id = o.product_id
            where o.id = product_option_values.option_id and p.status = 'active'));

create policy variants_public_read on variants
  for select to anon, authenticated using (
    status = 'active' and
    exists (select 1 from products p
             where p.id = variants.product_id and p.status = 'active'));

create policy variant_option_values_public_read on variant_option_values
  for select to anon, authenticated using (
    exists (select 1 from variants v
            join products p on p.id = v.product_id
            where v.id = variant_option_values.variant_id and p.status = 'active'));

create policy product_images_public_read on product_images
  for select to anon, authenticated using (
    exists (select 1 from products p
             where p.id = product_images.product_id and p.status = 'active'));

create policy product_categories_public_read on product_categories
  for select to anon, authenticated using (
    exists (select 1 from products p
             where p.id = product_categories.product_id and p.status = 'active'));

-- Cliente autenticado: solo sus propios pedidos
create policy orders_customer_read on orders
  for select to authenticated using (
    customer_id is not null and
    exists (select 1 from customers c
             where c.id = orders.customer_id and c.user_id = auth.uid()));

create policy order_items_customer_read on order_items
  for select to authenticated using (
    exists (select 1 from orders o
            join customers c on c.id = o.customer_id
            where o.id = order_items.order_id and c.user_id = auth.uid()));

create policy order_addresses_customer_read on order_addresses
  for select to authenticated using (
    exists (select 1 from orders o
            join customers c on c.id = o.customer_id
            where o.id = order_addresses.order_id and c.user_id = auth.uid()));

create policy fulfillments_customer_read on fulfillments
  for select to authenticated using (
    exists (select 1 from orders o
            join customers c on c.id = o.customer_id
            where o.id = fulfillments.order_id and c.user_id = auth.uid()));

-- =====================================================================
-- FIN. Tablas sin policy explicita quedan DENEGADAS para anon/authenticated
-- (deny-by-default) y solo accesibles via service_role desde el servidor.
-- =====================================================================


-- ==== 0002_bank_transfer_admin.sql ====

-- =====================================================================
--  E-COMMERCE DE INDUMENTARIA - MIGRACION 0002
--  Pago por transferencia bancaria (AUD), confirmacion admin,
--  zonas de envio y vencimiento de pedidos pendientes
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ZONAS DE ENVIO (shipping_zones)
--    Creada antes de orders para permitir la foreign key shipping_zone_id.
-- ---------------------------------------------------------------------

create table shipping_zones (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null,
  countries             char(2)[] not null default '{}',
  is_rest_of_world      boolean not null default false,
  standard_cents        integer not null check (standard_cents >= 0),
  express_cents         integer check (express_cents is null or express_cents >= 0),
  free_threshold_cents  integer check (free_threshold_cents is null or free_threshold_cents >= 0),
  is_active             boolean not null default true,
  position              integer not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- Solo una zona puede ser resto del mundo
create unique index shipping_zones_rest_of_world_idx on shipping_zones (is_rest_of_world)
  where is_rest_of_world = true;

create trigger set_updated_at before update on shipping_zones
  for each row execute function set_updated_at();

alter table shipping_zones enable row level security;

-- Lectura publica solo para zonas activas
create policy shipping_zones_public_read on shipping_zones
  for select to anon, authenticated using (is_active);

-- Semillas iniciales idempotentes
insert into shipping_zones (name, countries, is_rest_of_world, standard_cents, express_cents, free_threshold_cents, position)
select 'Australia', array['AU']::char(2)[], false, 995, 1495, 15000, 0
where not exists (select 1 from shipping_zones where name = 'Australia');

insert into shipping_zones (name, countries, is_rest_of_world, standard_cents, express_cents, free_threshold_cents, position)
select 'Resto del mundo', '{}'::char(2)[], true, 3500, null, null, 1
where not exists (select 1 from shipping_zones where is_rest_of_world = true);

-- ---------------------------------------------------------------------
-- 2. ORDENES (orders)
--    Metodo de pago (transferencia por defecto), nombre del cliente,
--    vencimiento y zona de envio.
-- ---------------------------------------------------------------------

alter table orders
  add column payment_method text not null default 'bank_transfer'
    check (payment_method in ('bank_transfer','stripe')),
  add column customer_name text,
  add column expires_at timestamptz,
  add column shipping_zone_id uuid references shipping_zones(id) on delete set null;

create index orders_expires_at_pending_idx on orders (expires_at)
  where payment_status = 'pending';

-- ---------------------------------------------------------------------
-- 3. PAGOS (payments)
--    Soporte para transferencia bancaria y confirmacion manual por admin.
-- ---------------------------------------------------------------------

alter table payments
  drop constraint payments_provider_check,
  add constraint payments_provider_check
    check (provider in ('stripe','bank_transfer','other','gift_card')),
  drop constraint payments_method_check,
  add constraint payments_method_check
    check (method in ('card','afterpay_clearpay','zip','link','bank_transfer','other','gift_card')),
  add column transfer_reference text,
  add column confirmed_by uuid references auth.users(id) on delete set null,
  add column confirmed_at timestamptz;

-- ---------------------------------------------------------------------
-- 4. DIRECCIONES DE ORDENES (order_addresses)
--    Soporte para envios internacionales (state y postcode opcionales fuera
--    de AU, ciudad obligatoria si suburb no aplica).
-- ---------------------------------------------------------------------

alter table order_addresses
  drop constraint order_addresses_state_check,
  drop constraint order_addresses_postcode_check,
  alter column state drop not null,
  alter column postcode drop not null,
  alter column suburb drop not null,
  add column city text,
  add constraint order_addresses_au_address_check
    check (country <> 'AU' or (postcode is not null and postcode ~ '^\d{4}$' and (state is null or state in ('NSW','VIC','QLD','WA','SA','TAS','ACT','NT')))),
  add constraint order_addresses_suburb_or_city_check
    check (suburb is not null or city is not null);

-- ---------------------------------------------------------------------
-- 5. CONFIGURACION DE LA TIENDA (store_settings)
--    Datos de cuenta bancaria y contacto WhatsApp para pagos en AUD.
-- ---------------------------------------------------------------------

alter table store_settings
  add column bank_account_name text,
  add column bank_bsb text check (bank_bsb is null or bank_bsb ~ '^\d{6}$'),
  add column bank_account_number text,
  add column bank_payid text,
  add column bank_transfer_instructions text,
  add column whatsapp_number text check (whatsapp_number is null or whatsapp_number ~ '^\+[1-9]\d{6,14}$'),
  add column pickup_address text;

-- ---------------------------------------------------------------------
-- 6. FUNCIONES DE STOCK: commit_stock CON NOTA PERSONALIZABLE
--    Reemplaza la nota fija de Stripe por parametro opcional.
-- ---------------------------------------------------------------------

drop function commit_stock(uuid);

create or replace function commit_stock(
  p_reservation_id uuid,
  p_note           text default 'Pago confirmado'
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v stock_reservations%rowtype;
begin
  select * into v from stock_reservations
   where id = p_reservation_id for update;

  if not found then
    raise exception 'RESERVA_NO_EXISTE: %', p_reservation_id;
  end if;

  if v.status = 'completed' then
    return 'already_committed';            -- reintento: no-op
  end if;

  if v.status = 'active' then
    update inventory
       set stock_on_hand = stock_on_hand - v.quantity,
           stock_reserved = stock_reserved - v.quantity
     where variant_id = v.variant_id;
  else
    -- reserva expirada/liberada: descontar stock directamente
    update inventory
       set stock_on_hand = stock_on_hand - v.quantity
     where variant_id = v.variant_id
       and stock_on_hand - stock_reserved >= v.quantity;

    if not found then
      raise exception 'STOCK_AGOTADO_TRAS_PAGO: variant=% reserva=%',
        v.variant_id, v.id using errcode = 'P0002';
    end if;
  end if;

  insert into inventory_movements
    (variant_id, delta, reason, reference_type, reference_id, note)
  values
    (v.variant_id, -v.quantity, 'sale', 'stock_reservation', v.id,
     coalesce(p_note, 'Pago confirmado'));

  update stock_reservations
     set status = 'completed', completed_at = now()
   where id = v.id;

  return 'committed';
end $$;

revoke all on function commit_stock(uuid, text) from public, anon, authenticated;
grant execute on function commit_stock(uuid, text) to service_role;

-- ---------------------------------------------------------------------
-- 7. VENCIMIENTO DE PEDIDOS PENDIENTES (expire_unpaid_orders)
--    Cancela pedidos vencidos y libera su stock reservado.
-- ---------------------------------------------------------------------

create or replace function expire_unpaid_orders(p_limit integer default 200)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  r_order record;
  r_res   record;
  v_count integer := 0;
begin
  for r_order in
    select id from orders
     where payment_status = 'pending'
       and expires_at < now()
     order by expires_at
     limit p_limit
     for update skip locked
  loop
    -- Liberar reservas activas asociadas a la orden
    for r_res in
      select id from stock_reservations
       where order_id = r_order.id
         and status = 'active'
    loop
      perform release_stock(r_res.id, 'expired');
    end loop;

    -- Cancelar la orden
    update orders
       set payment_status = 'cancelled',
           cancelled_at = now()
     where id = r_order.id;

    -- Registrar evento en la linea de tiempo
    insert into order_events (order_id, event_type, message, created_by)
    values (r_order.id, 'order_expired', 'Pedido vencido sin pago: stock liberado.', 'system');

    v_count := v_count + 1;
  end loop;

  return v_count;
end $$;

revoke all on function expire_unpaid_orders(integer) from public, anon, authenticated;
grant execute on function expire_unpaid_orders(integer) to service_role;

-- Job de cancelacion: vencer pedidos pendientes sin pago tras su TTL (24h).
-- Ejecutar via pg_cron cada 15 min:
--   select cron.schedule('expire-unpaid-orders', '*/15 * * * *',
--                        $$select expire_unpaid_orders();$$);

-- ---------------------------------------------------------------------
-- 8. STORAGE: BUCKET DE IMAGENES DE PRODUCTO
--    Bucket publico para imagenes del catalogo.
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;


-- =====================================================================
-- 0003 — Vencimiento automatico de pedidos sin pago (pg_cron)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. expire_unpaid_orders: ademas marca como 'failed' el pago pendiente
-- ---------------------------------------------------------------------

create or replace function expire_unpaid_orders(p_limit integer default 200)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  r_order record;
  r_res   record;
  v_count integer := 0;
begin
  for r_order in
    select id from orders
     where payment_status = 'pending'
       and expires_at < now()
     order by expires_at
     limit p_limit
     for update skip locked
  loop
    -- Liberar reservas activas asociadas a la orden
    for r_res in
      select id from stock_reservations
       where order_id = r_order.id
         and status = 'active'
    loop
      perform release_stock(r_res.id, 'expired');
    end loop;

    -- Cancelar la orden
    update orders
       set payment_status = 'cancelled',
           cancelled_at = now()
     where id = r_order.id;

    -- Cerrar el pago pendiente de la orden
    update payments
       set status = 'failed',
           updated_at = now()
     where order_id = r_order.id
       and status in ('requires_action', 'processing');

    -- Registrar evento en la linea de tiempo
    insert into order_events (order_id, event_type, message, created_by)
    values (r_order.id, 'order_expired', 'Pedido vencido sin pago: stock liberado.', 'system');

    v_count := v_count + 1;
  end loop;

  return v_count;
end $$;

revoke all on function expire_unpaid_orders(integer) from public, anon, authenticated;
grant execute on function expire_unpaid_orders(integer) to service_role;

-- ---------------------------------------------------------------------
-- 2. JOB pg_cron: cada 15 minutos
--    cron.schedule(job_name, ...) reemplaza el job con el mismo nombre
--    (pg_cron >= 1.3), asi que re-aplicar no lo duplica.
-- ---------------------------------------------------------------------

create extension if not exists pg_cron;

select cron.schedule(
  'expire-unpaid-orders',
  '*/15 * * * *',
  $$select public.expire_unpaid_orders();$$
);
