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
