-- =====================================================================
-- 0012 — ABN opcional en store_settings
-- La tienda puede operar sin ABN (venta informal). El check de 11 digitos
-- se mantiene: solo se valida cuando hay un valor.
-- =====================================================================

alter table store_settings
  alter column abn drop not null;
