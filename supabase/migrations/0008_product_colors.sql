-- 0008_product_colors.sql
-- Añade swatch_hex a product_option_values y color_value_id a product_images

alter table public.product_option_values
  add column swatch_hex text,
  add constraint product_option_values_swatch_hex_check
    check (swatch_hex is null or swatch_hex ~ '^#[0-9A-F]{6}$');

alter table public.product_images
  add column color_value_id uuid references public.product_option_values(id) on delete set null;

create index product_images_color_value_idx on public.product_images (color_value_id);
