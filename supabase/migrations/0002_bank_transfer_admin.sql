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
    check (provider in ('stripe','bank_transfer','other')),
  drop constraint payments_method_check,
  add constraint payments_method_check
    check (method in ('card','afterpay_clearpay','zip','link','bank_transfer','other')),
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
    check (country <> 'AU' or (state is not null and postcode is not null and state in ('NSW','VIC','QLD','WA','SA','TAS','ACT','NT') and postcode ~ '^\d{4}$')),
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
  add column whatsapp_number text check (whatsapp_number is null or whatsapp_number ~ '^\+[1-9]\d{6,14}$');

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
