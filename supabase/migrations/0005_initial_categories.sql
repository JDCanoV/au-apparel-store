-- =====================================================================
-- 0005 — Categorias iniciales de la tienda (EN / ES)
-- Idempotente: no toca categorias que ya existan con el mismo slug.
-- =====================================================================

insert into categories (slug, name, name_es, position) values
  ('new-arrivals',  'New Arrivals',    'Lo nuevo',        0),
  ('bodys',         'Bodys',           'Bodys',           1),
  ('tops-blouses',  'Tops & Blouses',  'Blusas',          2),
  ('skirts-shorts', 'Skirts & Shorts', 'Faldas y Shorts', 3),
  ('jeans',         'Jeans',           'Jeans',           4)
on conflict (slug) do nothing;
