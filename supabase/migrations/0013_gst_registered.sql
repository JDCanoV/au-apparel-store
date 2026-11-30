-- =====================================================================
-- 0013 — Interruptor de registro GST en store_settings
-- Sin registro GST la tienda no puede decir que sus precios incluyen GST
-- (ACCC / ATO). Por defecto false: el cliente opera sin ABN.
-- =====================================================================

alter table store_settings
  add column gst_registered boolean not null default false;
