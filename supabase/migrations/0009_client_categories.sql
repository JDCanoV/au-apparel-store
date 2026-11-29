-- =====================================================================
-- 0009 — Categorias definitivas del cliente (EN / ES)
-- Idempotente: inserta o actualiza name, name_es, position e is_active
-- por slug sin borrar ni desactivar otras categorias existentes.
-- =====================================================================

insert into categories (slug, name, name_es, position) values
  ('new-arrivals',  'New Arrivals',    'Lo nuevo',           0),
  ('bodys',         'Bodysuits',       'Bodys',              1),
  ('tops-blouses',  'Blouses',         'Blusas',             2),
  ('corsets',       'Corsets',         'Corset',             3),
  ('skirts-shorts', 'Skirts & Shorts', 'Faldas y Shorts',    4),
  ('colombia',      'Colombia',        'Colombia',           5),
  ('jeans',         'Jeans & Pants',   'Jeans y pantalones', 6)
on conflict (slug) do update set
  name      = excluded.name,
  name_es   = excluded.name_es,
  position  = excluded.position,
  is_active = true;
