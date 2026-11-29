-- =====================================================================
-- 0010 — Checkout simplificado (solo 6 campos, AU, sin email/last_name/state obligatorio)
-- =====================================================================

alter table orders
  alter column email drop not null;

alter table order_addresses
  alter column last_name drop not null,
  drop constraint order_addresses_au_address_check,
  add constraint order_addresses_au_address_check
    check (
      country <> 'AU'
      or (
        postcode is not null
        and postcode ~ '^\d{4}$'
        and (state is null or state in ('NSW','VIC','QLD','WA','SA','TAS','ACT','NT'))
      )
    );
