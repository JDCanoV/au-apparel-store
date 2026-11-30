-- =====================================================================
-- 0014 — Ventana de cambio por arrepentimiento: 14 dias (decision del cliente)
-- Cambia el default y actualiza la fila si seguia con el default anterior (30).
-- =====================================================================

alter table store_settings
  alter column standard_return_window_days set default 14;

update store_settings
  set standard_return_window_days = 14
  where standard_return_window_days = 30;
