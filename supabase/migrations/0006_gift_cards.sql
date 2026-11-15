-- =====================================================================
-- 0006 — Tarjetas de regalo (gift cards)
-- Base de datos y funciones de dominio para tarjetas de regalo digitales.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLA gift_cards
-- ---------------------------------------------------------------------

create table gift_cards (
  id                  uuid primary key default gen_random_uuid(),
  code                text unique not null,
  initial_cents       integer not null check (initial_cents > 0),
  balance_cents       integer not null check (balance_cents >= 0),
  reserved_cents      integer not null default 0 check (reserved_cents >= 0),
  currency            char(3) not null default 'AUD',
  status              text not null default 'active' check (status in ('active', 'void')),
  issued_at           timestamptz not null default now(),
  expires_at          timestamptz not null,
  recipient_name      text,
  recipient_contact   text,
  note                text,
  issued_by           uuid references auth.users(id) on delete set null,
  voided_at           timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint gift_cards_code_format check (code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  constraint gift_cards_reserved_lte_balance check (reserved_cents <= balance_cents),
  constraint gift_cards_balance_lte_initial check (balance_cents <= initial_cents),
  constraint gift_cards_expiry_min_3_years check (expires_at >= issued_at + interval '3 years')
);

create trigger set_updated_at before update on gift_cards
  for each row execute function set_updated_at();

alter table gift_cards enable row level security;

-- ---------------------------------------------------------------------
-- 2. TABLA gift_card_holds (saldo apartado por un pedido sin pagar)
-- ---------------------------------------------------------------------

create table gift_card_holds (
  id           uuid primary key default gen_random_uuid(),
  gift_card_id uuid not null references gift_cards(id) on delete restrict,
  order_id     uuid not null references orders(id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  status       text not null default 'active' check (status in ('active', 'captured', 'released')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  constraint gift_card_holds_order_unique unique (order_id)
);

alter table gift_card_holds enable row level security;

-- ---------------------------------------------------------------------
-- 3. TABLA gift_card_transactions (libro de movimientos, solo insert)
-- ---------------------------------------------------------------------

create table gift_card_transactions (
  id                  uuid primary key default gen_random_uuid(),
  gift_card_id        uuid not null references gift_cards(id) on delete restrict,
  order_id            uuid references orders(id) on delete set null,
  type                text not null check (type in ('issue', 'hold', 'capture', 'release', 'void')),
  amount_cents        integer not null,
  balance_after_cents integer not null check (balance_after_cents >= 0),
  note                text,
  created_by          text not null default 'system',
  created_at          timestamptz not null default now()
);

alter table gift_card_transactions enable row level security;

-- ---------------------------------------------------------------------
-- 4. MODIFICACIONES EN orders
-- ---------------------------------------------------------------------

alter table orders
  add column gift_card_total_cents integer not null default 0 check (gift_card_total_cents >= 0),
  add constraint orders_gift_card_lte_grand_total check (gift_card_total_cents <= grand_total_cents),
  drop constraint orders_payment_method_check,
  add constraint orders_payment_method_check check (payment_method in ('bank_transfer', 'stripe', 'gift_card'));

-- ---------------------------------------------------------------------
-- 5. INDICES
-- ---------------------------------------------------------------------

create index gift_cards_status_idx on gift_cards (status);
create index gift_cards_expires_at_idx on gift_cards (expires_at);

create index gift_card_holds_gift_card_status_idx on gift_card_holds (gift_card_id, status);
create index gift_card_holds_order_idx on gift_card_holds (order_id);

create index gift_card_transactions_card_idx on gift_card_transactions (gift_card_id, created_at desc);
create index gift_card_transactions_order_idx on gift_card_transactions (order_id);

-- ---------------------------------------------------------------------
-- 6. FUNCIONES SQL
-- ---------------------------------------------------------------------

-- Emisión de tarjeta de regalo
create or replace function issue_gift_card(
  p_code              text,
  p_amount_cents      integer,
  p_expires_at        timestamptz default null,
  p_recipient_name    text default null,
  p_recipient_contact text default null,
  p_note              text default null,
  p_issued_by         uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id         uuid;
  v_now        timestamptz := now();
  v_expires_at timestamptz;
  v_code       text;
  v_created_by text;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'GIFT_CARD_INVALID_AMOUNT: El monto debe ser mayor a cero' using errcode = 'P0001';
  end if;

  v_code := upper(trim(p_code));
  v_expires_at := coalesce(p_expires_at, v_now + interval '3 years');

  if v_expires_at < v_now + interval '3 years' then
    raise exception 'GIFT_CARD_INVALID_EXPIRY: La vigencia minima es de 3 anos' using errcode = 'P0001';
  end if;

  insert into gift_cards (
    code,
    initial_cents,
    balance_cents,
    reserved_cents,
    status,
    issued_at,
    expires_at,
    recipient_name,
    recipient_contact,
    note,
    issued_by
  ) values (
    v_code,
    p_amount_cents,
    p_amount_cents,
    0,
    'active',
    v_now,
    v_expires_at,
    p_recipient_name,
    p_recipient_contact,
    p_note,
    p_issued_by
  ) returning id into v_id;

  v_created_by := case
    when p_issued_by is not null then 'admin:' || p_issued_by::text
    else 'system'
  end;

  insert into gift_card_transactions (
    gift_card_id,
    order_id,
    type,
    amount_cents,
    balance_after_cents,
    note,
    created_by
  ) values (
    v_id,
    null,
    'issue',
    p_amount_cents,
    p_amount_cents,
    coalesce(p_note, 'Emision de tarjeta de regalo'),
    v_created_by
  );

  return v_id;
end $$;

-- Retención de saldo para un pedido
create or replace function hold_gift_card(
  p_code         text,
  p_order_id     uuid,
  p_amount_cents integer
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_existing_hold gift_card_holds%rowtype;
  v_card          gift_cards%rowtype;
  v_available     integer;
  v_code          text;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'GIFT_CARD_INVALID_AMOUNT: El monto debe ser mayor a cero' using errcode = 'P0001';
  end if;

  -- Idempotencia: si ya existe un hold activo de ese pedido, devuelve su monto sin duplicar
  select * into v_existing_hold from gift_card_holds
   where order_id = p_order_id for update;

  if found and v_existing_hold.status = 'active' then
    return v_existing_hold.amount_cents;
  end if;

  v_code := upper(trim(p_code));

  select * into v_card from gift_cards
   where code = v_code for update;

  if not found then
    raise exception 'GIFT_CARD_NOT_FOUND: Tarjeta no encontrada' using errcode = 'P0001';
  end if;

  if v_card.status = 'void' then
    raise exception 'GIFT_CARD_VOID: La tarjeta ha sido anulada' using errcode = 'P0001';
  end if;

  if v_card.expires_at <= now() then
    raise exception 'GIFT_CARD_EXPIRED: La tarjeta ha expirado' using errcode = 'P0001';
  end if;

  v_available := v_card.balance_cents - v_card.reserved_cents;
  if v_available < p_amount_cents then
    raise exception 'GIFT_CARD_INSUFFICIENT: Saldo disponible insuficiente (disponible: %, solicitado: %)',
      v_available, p_amount_cents using errcode = 'P0001';
  end if;

  update gift_cards
     set reserved_cents = reserved_cents + p_amount_cents
   where id = v_card.id;

  insert into gift_card_holds (
    gift_card_id,
    order_id,
    amount_cents,
    status
  ) values (
    v_card.id,
    p_order_id,
    p_amount_cents,
    'active'
  );

  insert into gift_card_transactions (
    gift_card_id,
    order_id,
    type,
    amount_cents,
    balance_after_cents,
    note,
    created_by
  ) values (
    v_card.id,
    p_order_id,
    'hold',
    p_amount_cents,
    v_card.balance_cents,
    'Retencion para pedido ' || p_order_id::text,
    'system'
  );

  return p_amount_cents;
end $$;

-- Captura de saldo retenido (pago confirmado)
create or replace function capture_gift_card_hold(p_order_id uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_hold        gift_card_holds%rowtype;
  v_card        gift_cards%rowtype;
  v_new_balance integer;
begin
  select * into v_hold from gift_card_holds
   where order_id = p_order_id for update;

  -- Idempotente: si el pedido no tiene hold activo devuelve 0
  if not found or v_hold.status <> 'active' then
    return 0;
  end if;

  select * into v_card from gift_cards
   where id = v_hold.gift_card_id for update;

  v_new_balance := v_card.balance_cents - v_hold.amount_cents;

  update gift_cards
     set balance_cents = v_new_balance,
         reserved_cents = v_card.reserved_cents - v_hold.amount_cents
   where id = v_card.id;

  update gift_card_holds
     set status = 'captured',
         resolved_at = now()
   where id = v_hold.id;

  insert into gift_card_transactions (
    gift_card_id,
    order_id,
    type,
    amount_cents,
    balance_after_cents,
    note,
    created_by
  ) values (
    v_card.id,
    p_order_id,
    'capture',
    v_hold.amount_cents,
    v_new_balance,
    'Cobro de pedido ' || p_order_id::text,
    'system'
  );

  return v_hold.amount_cents;
end $$;

-- Liberación de saldo retenido
create or replace function release_gift_card_hold(p_order_id uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_hold gift_card_holds%rowtype;
  v_card gift_cards%rowtype;
begin
  select * into v_hold from gift_card_holds
   where order_id = p_order_id for update;

  -- Idempotente: sin hold activo devuelve 0
  if not found or v_hold.status <> 'active' then
    return 0;
  end if;

  select * into v_card from gift_cards
   where id = v_hold.gift_card_id for update;

  update gift_cards
     set reserved_cents = v_card.reserved_cents - v_hold.amount_cents
   where id = v_card.id;

  update gift_card_holds
     set status = 'released',
         resolved_at = now()
   where id = v_hold.id;

  insert into gift_card_transactions (
    gift_card_id,
    order_id,
    type,
    amount_cents,
    balance_after_cents,
    note,
    created_by
  ) values (
    v_card.id,
    p_order_id,
    'release',
    v_hold.amount_cents,
    v_card.balance_cents,
    'Liberacion de retencion de pedido ' || p_order_id::text,
    'system'
  );

  return v_hold.amount_cents;
end $$;

-- Anulación de tarjeta de regalo
create or replace function void_gift_card(
  p_gift_card_id uuid,
  p_by           text default null,
  p_note         text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_card         gift_cards%rowtype;
  v_active_holds integer;
  v_created_by   text;
begin
  select * into v_card from gift_cards
   where id = p_gift_card_id for update;

  if not found then
    raise exception 'GIFT_CARD_NOT_FOUND: Tarjeta no encontrada' using errcode = 'P0001';
  end if;

  if v_card.status = 'void' then
    return;
  end if;

  -- Solo si no hay holds activos
  select count(*) into v_active_holds
    from gift_card_holds
   where gift_card_id = p_gift_card_id
     and status = 'active';

  if v_active_holds > 0 then
    raise exception 'GIFT_CARD_HAS_HOLDS: No se puede anular una tarjeta con retenciones activas' using errcode = 'P0001';
  end if;

  update gift_cards
     set status = 'void',
         voided_at = now()
   where id = p_gift_card_id;

  v_created_by := case
    when p_by is null or p_by = '' then 'system'
    when p_by like 'admin:%' or p_by in ('system', 'customer') then p_by
    else 'admin:' || p_by
  end;

  insert into gift_card_transactions (
    gift_card_id,
    order_id,
    type,
    amount_cents,
    balance_after_cents,
    note,
    created_by
  ) values (
    p_gift_card_id,
    null,
    'void',
    0,
    v_card.balance_cents,
    coalesce(p_note, 'Tarjeta anulada'),
    v_created_by
  );
end $$;

-- Actualización de expire_unpaid_orders con liberación de gift card holds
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

    -- Liberar retencion de tarjeta de regalo si existe
    perform release_gift_card_hold(r_order.id);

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

-- ---------------------------------------------------------------------
-- 7. PERMISOS Y REVOCACIONES
-- ---------------------------------------------------------------------

revoke all on function issue_gift_card(text, integer, timestamptz, text, text, text, uuid) from public, anon, authenticated;
grant execute on function issue_gift_card(text, integer, timestamptz, text, text, text, uuid) to service_role;

revoke all on function hold_gift_card(text, uuid, integer) from public, anon, authenticated;
grant execute on function hold_gift_card(text, uuid, integer) to service_role;

revoke all on function capture_gift_card_hold(uuid) from public, anon, authenticated;
grant execute on function capture_gift_card_hold(uuid) to service_role;

revoke all on function release_gift_card_hold(uuid) from public, anon, authenticated;
grant execute on function release_gift_card_hold(uuid) to service_role;

revoke all on function void_gift_card(uuid, text, text) from public, anon, authenticated;
grant execute on function void_gift_card(uuid, text, text) to service_role;

revoke all on function expire_unpaid_orders(integer) from public, anon, authenticated;
grant execute on function expire_unpaid_orders(integer) to service_role;
