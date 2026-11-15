-- =====================================================================
-- 0007 — Pagos con tarjeta de regalo (gift cards)
-- Amplia los checks de payments.provider y payments.method para aceptar 'gift_card'.
-- =====================================================================

alter table payments
  drop constraint payments_provider_check,
  add constraint payments_provider_check
    check (provider in ('stripe', 'bank_transfer', 'other', 'gift_card')),
  drop constraint payments_method_check,
  add constraint payments_method_check
    check (method in ('card', 'afterpay_clearpay', 'zip', 'link', 'bank_transfer', 'other', 'gift_card'));
