-- =====================================================================
-- 0011 — Pick up orders (store_settings.pickup_address + orders.shipping_method check)
-- =====================================================================

alter table store_settings
  add column pickup_address text;

alter table orders
  add constraint orders_shipping_method_check
    check (shipping_method is null or shipping_method in ('standard', 'express', 'pickup'));
