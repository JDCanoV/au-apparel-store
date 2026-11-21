import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import {
  CatalogError,
  generateVariantSku,
  pgError,
  type AdminCatalogDb,
  type AdminCatalogTx,
} from "./admin-catalog";
import { resolveUniqueSlug } from "./admin-product-new";
import {
  categories,
  inventory,
  productCategories,
  productImages,
  productOptionValues,
  productOptions,
  products,
  variantOptionValues,
  variants,
} from "./db/schema";
import type * as schema from "./db/schema";

export type ProductColorsDbOrTx = AdminCatalogDb | AdminCatalogTx;

export const COLOR_OPTION_NAME = "Color";
export const SIZE_OPTION_NAME = "Size";

/**
 * Genera el título canónico de variante `${color} / ${talla}`.
 */
export function buildColorVariantTitle(color: string, size: string): string {
  return `${color} / ${size}`;
}

/**
 * Normaliza un código hex: acepta "#abc", "abc", "#aabbcc", "AABBCC" -> "#AABBCC".
 * Cualquier otra cosa -> null.
 */
export function normalizeHex(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  const clean = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    const r = clean[0];
    const g = clean[1];
    const b = clean[2];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean}`.toUpperCase();
  }
  return null;
}

/**
 * Lista los nombres de los colores activos de un producto que no tienen
 * al menos una imagen asociada con su color_value_id.
 */
export async function missingColorImages(
  dbOrTx: ProductColorsDbOrTx,
  productId: string,
): Promise<string[]> {
  // 1. Comprobar si el producto tiene opción Color
  const [colorOption] = await dbOrTx
    .select({ id: productOptions.id })
    .from(productOptions)
    .where(
      and(
        eq(productOptions.product_id, productId),
        eq(productOptions.name, COLOR_OPTION_NAME),
      ),
    )
    .limit(1);

  if (!colorOption) return [];

  // 2. Valores de opción para Color
  const colorValues = await dbOrTx
    .select({ id: productOptionValues.id, value: productOptionValues.value })
    .from(productOptionValues)
    .where(eq(productOptionValues.option_id, colorOption.id));

  if (colorValues.length === 0) return [];

  const colorValueIds = colorValues.map((cv) => cv.id);

  // 3. Colores con variantes activas
  const activeColorRows = await dbOrTx
    .select({ colorValueId: variantOptionValues.option_value_id })
    .from(variants)
    .innerJoin(
      variantOptionValues,
      eq(variantOptionValues.variant_id, variants.id),
    )
    .where(
      and(
        eq(variants.product_id, productId),
        eq(variants.status, "active"),
        inArray(variantOptionValues.option_value_id, colorValueIds),
      ),
    );

  const activeColorValueIds = new Set(activeColorRows.map((r) => r.colorValueId));
  if (activeColorValueIds.size === 0) return [];

  // 4. Imágenes asociadas a colores activos
  const imageRows = await dbOrTx
    .select({ colorValueId: productImages.color_value_id })
    .from(productImages)
    .where(
      and(
        eq(productImages.product_id, productId),
        inArray(productImages.color_value_id, Array.from(activeColorValueIds)),
      ),
    );

  const colorsWithImages = new Set(
    imageRows
      .map((r) => r.colorValueId)
      .filter((id): id is string => typeof id === "string"),
  );

  // 5. Nombres de colores faltantes
  const missing: string[] = [];
  for (const cv of colorValues) {
    if (activeColorValueIds.has(cv.id) && !colorsWithImages.has(cv.id)) {
      missing.push(cv.value);
    }
  }

  return missing;
}

export interface ColorInput {
  name: string;
  hex: string;
  priceCents: number;
  compareAtPriceCents?: number | null;
  stockBySize: Record<string, number>;
}

export interface CreateProductWithColorsParams {
  title: string;
  description?: string | null;
  categoryIds?: string[];
  status?: "draft" | "active" | "archived";
  adminId: string;
  sizes: string[];
  colors: ColorInput[];
}

export interface CreateProductWithColorsResult {
  product: schema.Product;
  colorValueIds: Record<string, string>;
}

/**
 * Crea un producto completo con colores y tallas en UNA sola transacción:
 * 1. Producto con slug único autogenerado.
 * 2. Categorías en product_categories.
 * 3. Opciones "Color" (position 0) y "Size" (position 1) con sus valores y swatch_hex.
 * 4. Variantes color x talla con precio del color y SKU autogenerado.
 * 5. variant_option_values.
 * 6. inventory en 0 y stock inicial mediante adjust_stock 'restock'.
 */
export async function createProductWithColors(
  dbOrTx: ProductColorsDbOrTx,
  {
    title,
    description,
    categoryIds = [],
    status = "active",
    adminId,
    sizes,
    colors,
  }: CreateProductWithColorsParams,
): Promise<CreateProductWithColorsResult> {
  const cleanTitle = title?.trim();
  if (!cleanTitle) {
    throw new CatalogError("El título del producto es obligatorio", "TITLE_REQUIRED");
  }

  if (!["draft", "active", "archived"].includes(status)) {
    throw new CatalogError("Estado de producto inválido", "STATUS_INVALID");
  }

  const cleanAdminId = adminId?.trim();
  if (!cleanAdminId) {
    throw new CatalogError("El identificador del admin es obligatorio", "ADMIN_ID_REQUIRED");
  }

  if (!Array.isArray(sizes) || sizes.length === 0) {
    throw new CatalogError("Debe incluir al menos una talla", "SIZE_REQUIRED");
  }

  const cleanSizes: string[] = [];
  const seenSizes = new Set<string>();
  for (const s of sizes) {
    const cs = s?.trim();
    if (!cs) {
      throw new CatalogError("Todas las tallas deben tener un nombre", "SIZE_NAME_REQUIRED");
    }
    const lower = cs.toLowerCase();
    if (seenSizes.has(lower)) {
      throw new CatalogError("No puede haber tallas repetidas", "SIZE_NAME_CONFLICT");
    }
    seenSizes.add(lower);
    cleanSizes.push(cs);
  }

  if (!Array.isArray(colors) || colors.length === 0) {
    throw new CatalogError("Debe incluir al menos un color", "COLOR_REQUIRED");
  }

  const seenColors = new Set<string>();
  for (const c of colors) {
    const cName = c.name?.trim();
    if (!cName) {
      throw new CatalogError("El nombre del color es obligatorio", "COLOR_NAME_REQUIRED");
    }
    const lower = cName.toLowerCase();
    if (seenColors.has(lower)) {
      throw new CatalogError("No puede haber colores repetidos", "COLOR_NAME_CONFLICT");
    }
    seenColors.add(lower);

    const normHex = normalizeHex(c.hex);
    if (!normHex) {
      throw new CatalogError("El código de color hexadecimal no es válido", "COLOR_HEX_INVALID");
    }

    if (!Number.isInteger(c.priceCents) || c.priceCents < 0) {
      throw new CatalogError("El precio debe ser un número entero mayor o igual a 0", "PRICE_INVALID");
    }

    if (c.compareAtPriceCents !== undefined && c.compareAtPriceCents !== null) {
      if (!Number.isInteger(c.compareAtPriceCents) || c.compareAtPriceCents < 0) {
        throw new CatalogError("El precio de comparación debe ser un número entero mayor o igual a 0", "COMPARE_AT_PRICE_INVALID");
      }
      if (c.compareAtPriceCents <= c.priceCents) {
        throw new CatalogError("El precio de comparación debe ser mayor al precio", "COMPARE_AT_PRICE_LOWER");
      }
    }

    for (const size of cleanSizes) {
      const qty = c.stockBySize?.[size] ?? 0;
      if (!Number.isInteger(qty) || qty < 0 || qty > 9999) {
        throw new CatalogError("La cantidad de inventario debe ser un entero entre 0 y 9999", "STOCK_ADJUSTMENT_INVALID");
      }
    }

    if (c.stockBySize) {
      for (const qty of Object.values(c.stockBySize)) {
        if (!Number.isInteger(qty) || qty < 0 || qty > 9999) {
          throw new CatalogError("La cantidad de inventario debe ser un entero entre 0 y 9999", "STOCK_ADJUSTMENT_INVALID");
        }
      }
    }
  }

  return await dbOrTx.transaction(async (tx) => {
    // 1. Slug único
    const productSlug = await resolveUniqueSlug(tx, cleanTitle);

    // 2. Insertar producto
    let product: schema.Product;
    try {
      const [insertedProduct] = await tx
        .insert(products)
        .values({
          title: cleanTitle,
          slug: productSlug,
          description: description?.trim() || null,
          status,
          published_at: status === "active" ? new Date() : null,
        })
        .returning();
      product = insertedProduct;
    } catch (err: unknown) {
      if (err instanceof CatalogError) throw err;
      if (pgError(err).code === "23505") {
        throw new CatalogError(
          `Ya existe un producto con el slug "${productSlug}"`,
          "SLUG_CONFLICT",
          { cause: err },
        );
      }
      throw err;
    }

    // 3. Categorías
    const uniqueCategoryIds = Array.from(new Set(categoryIds.filter(Boolean)));
    if (uniqueCategoryIds.length > 0) {
      const validCategories = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(inArray(categories.id, uniqueCategoryIds));

      if (validCategories.length > 0) {
        await tx
          .insert(productCategories)
          .values(
            validCategories.map((cat) => ({
              product_id: product.id,
              category_id: cat.id,
            })),
          )
          .onConflictDoNothing();
      }
    }

    // 4. Opciones Color y Size
    const [colorOption] = await tx
      .insert(productOptions)
      .values({
        product_id: product.id,
        name: COLOR_OPTION_NAME,
        position: 0,
      })
      .returning();

    const [sizeOption] = await tx
      .insert(productOptions)
      .values({
        product_id: product.id,
        name: SIZE_OPTION_NAME,
        position: 1,
      })
      .returning();

    // 5. Valores de opciones
    const insertedColorValues = await tx
      .insert(productOptionValues)
      .values(
        colors.map((c, idx) => ({
          option_id: colorOption.id,
          value: c.name.trim(),
          position: idx,
          swatch_hex: normalizeHex(c.hex)!,
        })),
      )
      .returning();

    const colorValueIds: Record<string, string> = {};
    for (const cv of insertedColorValues) {
      colorValueIds[cv.value] = cv.id;
    }

    const insertedSizeValues = await tx
      .insert(productOptionValues)
      .values(
        cleanSizes.map((s, idx) => ({
          option_id: sizeOption.id,
          value: s,
          position: idx,
        })),
      )
      .returning();

    // 6. Variantes, variant_option_values e inventario
    const usedSkusInBatch = new Set<string>();
    let positionCounter = 0;

    for (let ci = 0; ci < colors.length; ci++) {
      const colorInput = colors[ci];
      const colorVal = insertedColorValues[ci];

      for (let si = 0; si < cleanSizes.length; si++) {
        const sizeName = cleanSizes[si];
        const sizeVal = insertedSizeValues[si];

        const variantTitle = buildColorVariantTitle(colorVal.value, sizeName);
        const uniqueSku = await generateVariantSku(tx, {
          productSlug,
          title: variantTitle,
          usedSkus: usedSkusInBatch,
        });

        const [variant] = await tx
          .insert(variants)
          .values({
            product_id: product.id,
            sku: uniqueSku,
            title: variantTitle,
            price_cents: colorInput.priceCents,
            compare_at_price_cents: colorInput.compareAtPriceCents ?? null,
            position: positionCounter++,
            status: "active",
          })
          .returning();

        // Mapeo opción-valor
        await tx.insert(variantOptionValues).values([
          { variant_id: variant.id, option_value_id: colorVal.id },
          { variant_id: variant.id, option_value_id: sizeVal.id },
        ]);

        // Fila de inventory inicial en 0
        await tx
          .insert(inventory)
          .values({
            variant_id: variant.id,
            stock_on_hand: 0,
            stock_reserved: 0,
          })
          .onConflictDoNothing();

        // Stock inicial mediante adjust_stock
        const qty = colorInput.stockBySize?.[sizeName] ?? 0;
        if (qty > 0) {
          try {
            await tx.execute(
              sql`select adjust_stock(
                ${variant.id}::uuid,
                ${qty}::integer,
                'restock'::text,
                null::text,
                ${cleanAdminId}::uuid
              ) as adjust_stock`,
            );
          } catch (err: unknown) {
            if (err instanceof CatalogError) throw err;
            if (pgError(err).message.includes("AJUSTE_INVALIDO")) {
              throw new CatalogError(
                "El ajuste de stock no es válido",
                "STOCK_ADJUSTMENT_INVALID",
                { cause: err },
              );
            }
            throw err;
          }
        }
      }
    }

    return { product, colorValueIds };
  });
}

export interface AddColorToProductParams {
  productId: string;
  name: string;
  hex: string;
  priceCents: number;
  compareAtPriceCents?: number | null;
  stockBySize?: Record<string, number>;
  adminId: string;
  existingVariantsColor?: {
    name: string;
    hex: string;
  };
}

export interface AddColorToProductResult {
  colorValueId: string;
  variants: schema.Variant[];
}

/**
 * Añade un color al producto y genera una variante por cada talla activa.
 * Si el producto ya tiene variantes pero carece de opción Color (producto viejo),
 * exige existingVariantsColor para migrarlo sin tocar stock ni precios.
 */
export async function addColorToProduct(
  dbOrTx: ProductColorsDbOrTx,
  {
    productId,
    name,
    hex,
    priceCents,
    compareAtPriceCents,
    stockBySize,
    adminId,
    existingVariantsColor,
  }: AddColorToProductParams,
): Promise<AddColorToProductResult> {
  const cleanName = name?.trim();
  if (!cleanName) {
    throw new CatalogError("El nombre del color es obligatorio", "COLOR_NAME_REQUIRED");
  }

  const normHex = normalizeHex(hex);
  if (!normHex) {
    throw new CatalogError("El código de color hexadecimal no es válido", "COLOR_HEX_INVALID");
  }

  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new CatalogError("El precio debe ser un número entero mayor o igual a 0", "PRICE_INVALID");
  }

  if (compareAtPriceCents !== undefined && compareAtPriceCents !== null) {
    if (!Number.isInteger(compareAtPriceCents) || compareAtPriceCents < 0) {
      throw new CatalogError("El precio de comparación debe ser un número entero mayor o igual a 0", "COMPARE_AT_PRICE_INVALID");
    }
    if (compareAtPriceCents <= priceCents) {
      throw new CatalogError("El precio de comparación debe ser mayor al precio", "COMPARE_AT_PRICE_LOWER");
    }
  }

  const cleanAdminId = adminId?.trim();
  if (!cleanAdminId) {
    throw new CatalogError("El identificador del admin es obligatorio", "ADMIN_ID_REQUIRED");
  }

  return await dbOrTx.transaction(async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!product) {
      throw new CatalogError("Producto no encontrado", "PRODUCT_NOT_FOUND");
    }

    const options = await tx
      .select()
      .from(productOptions)
      .where(eq(productOptions.product_id, productId));

    let colorOption = options.find((o) => o.name === COLOR_OPTION_NAME);
    let sizeOption = options.find((o) => o.name === SIZE_OPTION_NAME);

    const existingVariants = await tx
      .select()
      .from(variants)
      .where(eq(variants.product_id, productId))
      .orderBy(asc(variants.position));

    // Si no tiene opción Color pero tiene variantes existentes -> migración de producto viejo
    if (!colorOption) {
      if (existingVariants.length > 0) {
        if (!existingVariantsColor?.name?.trim() || !existingVariantsColor?.hex) {
          throw new CatalogError(
            "Debe especificar el color para las variantes existentes",
            "EXISTING_COLOR_REQUIRED",
          );
        }

        const existingHex = normalizeHex(existingVariantsColor.hex);
        if (!existingHex) {
          throw new CatalogError(
            "El código de color hexadecimal no es válido",
            "COLOR_HEX_INVALID",
          );
        }

        const existingName = existingVariantsColor.name.trim();
        if (existingName.toLowerCase() === cleanName.toLowerCase()) {
          throw new CatalogError(
            "No puede haber colores repetidos",
            "COLOR_NAME_CONFLICT",
          );
        }

        // Crear opciones Color y Size
        if (!colorOption) {
          [colorOption] = await tx
            .insert(productOptions)
            .values({ product_id: productId, name: COLOR_OPTION_NAME, position: 0 })
            .returning();
        }
        if (!sizeOption) {
          [sizeOption] = await tx
            .insert(productOptions)
            .values({ product_id: productId, name: SIZE_OPTION_NAME, position: 1 })
            .returning();
        }

        // Crear valor del color existente
        const [existingColorVal] = await tx
          .insert(productOptionValues)
          .values({
            option_id: colorOption.id,
            value: existingName,
            position: 0,
            swatch_hex: existingHex,
          })
          .returning();

        // Asignar todas las variantes existentes a ese color y talla
        for (let i = 0; i < existingVariants.length; i++) {
          const ev = existingVariants[i];
          const sizeName = ev.title.trim();

          let [sizeVal] = await tx
            .select()
            .from(productOptionValues)
            .where(
              and(
                eq(productOptionValues.option_id, sizeOption.id),
                eq(productOptionValues.value, sizeName),
              ),
            )
            .limit(1);

          if (!sizeVal) {
            [sizeVal] = await tx
              .insert(productOptionValues)
              .values({
                option_id: sizeOption.id,
                value: sizeName,
                position: i,
              })
              .returning();
          }

          const newTitle = buildColorVariantTitle(existingName, sizeName);
          await tx
            .update(variants)
            .set({ title: newTitle, updated_at: sql`now()` })
            .where(eq(variants.id, ev.id));

          await tx
            .insert(variantOptionValues)
            .values([
              { variant_id: ev.id, option_value_id: existingColorVal.id },
              { variant_id: ev.id, option_value_id: sizeVal.id },
            ])
            .onConflictDoNothing();
        }
      } else {
        if (!colorOption) {
          [colorOption] = await tx
            .insert(productOptions)
            .values({ product_id: productId, name: COLOR_OPTION_NAME, position: 0 })
            .returning();
        }
        if (!sizeOption) {
          [sizeOption] = await tx
            .insert(productOptions)
            .values({ product_id: productId, name: SIZE_OPTION_NAME, position: 1 })
            .returning();
        }
      }
    }

    // Comprobar si el nombre de color ya existe en este producto
    const existingColorValues = await tx
      .select()
      .from(productOptionValues)
      .where(eq(productOptionValues.option_id, colorOption!.id))
      .orderBy(asc(productOptionValues.position));

    for (const ec of existingColorValues) {
      if (ec.value.toLowerCase() === cleanName.toLowerCase()) {
        throw new CatalogError("No puede haber colores repetidos", "COLOR_NAME_CONFLICT");
      }
    }

    // Insertar nuevo color
    const [newColorVal] = await tx
      .insert(productOptionValues)
      .values({
        option_id: colorOption!.id,
        value: cleanName,
        position: existingColorValues.length,
        swatch_hex: normHex,
      })
      .returning();

    // Obtener tallas activas del producto
    let activeSizes: { id: string; value: string; position: number }[] = [];
    if (sizeOption) {
      activeSizes = await tx
        .select({
          id: productOptionValues.id,
          value: productOptionValues.value,
          position: productOptionValues.position,
        })
        .from(productOptionValues)
        .where(
          and(
            eq(productOptionValues.option_id, sizeOption.id),
            sql`exists (
              select 1 from ${variants} v
              join ${variantOptionValues} vov on vov.variant_id = v.id
              where vov.option_value_id = ${productOptionValues.id}
                and v.product_id = ${productId}
                and v.status = 'active'
            )`,
          ),
        )
        .orderBy(asc(productOptionValues.position));

      if (activeSizes.length === 0) {
        activeSizes = await tx
          .select({
            id: productOptionValues.id,
            value: productOptionValues.value,
            position: productOptionValues.position,
          })
          .from(productOptionValues)
          .where(eq(productOptionValues.option_id, sizeOption.id))
          .orderBy(asc(productOptionValues.position));
      }
    }

    for (const s of activeSizes) {
      const qty = stockBySize?.[s.value] ?? 0;
      if (!Number.isInteger(qty) || qty < 0 || qty > 9999) {
        throw new CatalogError("La cantidad de inventario debe ser un entero entre 0 y 9999", "STOCK_ADJUSTMENT_INVALID");
      }
    }

    // Crear una variante por cada talla activa
    const createdVariants: schema.Variant[] = [];
    const usedSkus = new Set<string>();
    const maxPosResult = await tx
      .select({ maxPos: sql<number>`coalesce(max(${variants.position}), -1)` })
      .from(variants)
      .where(eq(variants.product_id, productId));
    let nextPos = (maxPosResult[0]?.maxPos ?? -1) + 1;

    for (const s of activeSizes) {
      const variantTitle = buildColorVariantTitle(cleanName, s.value);
      const uniqueSku = await generateVariantSku(tx, {
        productSlug: product.slug,
        title: variantTitle,
        usedSkus,
      });

      const [variant] = await tx
        .insert(variants)
        .values({
          product_id: productId,
          sku: uniqueSku,
          title: variantTitle,
          price_cents: priceCents,
          compare_at_price_cents: compareAtPriceCents ?? null,
          position: nextPos++,
          status: "active",
        })
        .returning();

      createdVariants.push(variant);

      await tx.insert(variantOptionValues).values([
        { variant_id: variant.id, option_value_id: newColorVal.id },
        { variant_id: variant.id, option_value_id: s.id },
      ]);

      await tx
        .insert(inventory)
        .values({
          variant_id: variant.id,
          stock_on_hand: 0,
          stock_reserved: 0,
        })
        .onConflictDoNothing();

      const qty = stockBySize?.[s.value] ?? 0;
      if (qty > 0) {
        await tx.execute(
          sql`select adjust_stock(
            ${variant.id}::uuid,
            ${qty}::integer,
            'restock'::text,
            null::text,
            ${cleanAdminId}::uuid
          ) as adjust_stock`,
        );
      }
    }

    return { colorValueId: newColorVal.id, variants: createdVariants };
  });
}

export interface AddSizeToColoredProductParams {
  productId: string;
  size: string;
  stockByColor?: Record<string, number>;
  adminId: string;
}

export interface AddSizeToColoredProductResult {
  sizeValueId: string;
  variants: schema.Variant[];
}

/**
 * Añade una talla a un producto con colores, creando una variante por cada color activo
 * con el precio de ese color.
 */
export async function addSizeToColoredProduct(
  dbOrTx: ProductColorsDbOrTx,
  {
    productId,
    size,
    stockByColor = {},
    adminId,
  }: AddSizeToColoredProductParams,
): Promise<AddSizeToColoredProductResult> {
  const cleanSize = size?.trim();
  if (!cleanSize) {
    throw new CatalogError("El nombre de la talla es obligatorio", "SIZE_NAME_REQUIRED");
  }

  const cleanAdminId = adminId?.trim();
  if (!cleanAdminId) {
    throw new CatalogError("El identificador del admin es obligatorio", "ADMIN_ID_REQUIRED");
  }

  return await dbOrTx.transaction(async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!product) {
      throw new CatalogError("Producto no encontrado", "PRODUCT_NOT_FOUND");
    }

    const options = await tx
      .select()
      .from(productOptions)
      .where(eq(productOptions.product_id, productId));

    const colorOption = options.find((o) => o.name === COLOR_OPTION_NAME);
    let sizeOption = options.find((o) => o.name === SIZE_OPTION_NAME);

    if (!colorOption) {
      throw new CatalogError("El producto no tiene colores", "COLOR_REQUIRED");
    }

    if (!sizeOption) {
      [sizeOption] = await tx
        .insert(productOptions)
        .values({ product_id: productId, name: SIZE_OPTION_NAME, position: 1 })
        .returning();
    }

    // Comprobar si la talla ya existe
    const existingSizeValues = await tx
      .select()
      .from(productOptionValues)
      .where(eq(productOptionValues.option_id, sizeOption.id))
      .orderBy(asc(productOptionValues.position));

    for (const es of existingSizeValues) {
      if (es.value.toLowerCase() === cleanSize.toLowerCase()) {
        throw new CatalogError("Ya existe una talla con ese nombre", "SIZE_NAME_CONFLICT");
      }
    }

    // Obtener colores activos del producto
    const activeColors = await tx
      .select({
        id: productOptionValues.id,
        value: productOptionValues.value,
        position: productOptionValues.position,
      })
      .from(productOptionValues)
      .where(
        and(
          eq(productOptionValues.option_id, colorOption.id),
          sql`exists (
            select 1 from ${variants} v
            join ${variantOptionValues} vov on vov.variant_id = v.id
            where vov.option_value_id = ${productOptionValues.id}
              and v.product_id = ${productId}
              and v.status = 'active'
          )`,
        ),
      )
      .orderBy(asc(productOptionValues.position));

    if (activeColors.length === 0) {
      throw new CatalogError("El producto no tiene colores activos", "COLOR_REQUIRED");
    }

    for (const c of activeColors) {
      const qty = stockByColor[c.id] ?? 0;
      if (!Number.isInteger(qty) || qty < 0 || qty > 9999) {
        throw new CatalogError("La cantidad de inventario debe ser un entero entre 0 y 9999", "STOCK_ADJUSTMENT_INVALID");
      }
    }

    // Insertar nueva talla
    const [newSizeVal] = await tx
      .insert(productOptionValues)
      .values({
        option_id: sizeOption.id,
        value: cleanSize,
        position: existingSizeValues.length,
      })
      .returning();

    // Crear variantes por cada color activo
    const createdVariants: schema.Variant[] = [];
    const usedSkus = new Set<string>();
    const maxPosResult = await tx
      .select({ maxPos: sql<number>`coalesce(max(${variants.position}), -1)` })
      .from(variants)
      .where(eq(variants.product_id, productId));
    let nextPos = (maxPosResult[0]?.maxPos ?? -1) + 1;

    for (const c of activeColors) {
      const [sample] = await tx
        .select({
          price_cents: variants.price_cents,
          compare_at_price_cents: variants.compare_at_price_cents,
        })
        .from(variants)
        .innerJoin(variantOptionValues, eq(variantOptionValues.variant_id, variants.id))
        .where(
          and(
            eq(variantOptionValues.option_value_id, c.id),
            eq(variants.product_id, productId),
            eq(variants.status, "active"),
          ),
        )
        .limit(1);

      const variantTitle = buildColorVariantTitle(c.value, cleanSize);
      const uniqueSku = await generateVariantSku(tx, {
        productSlug: product.slug,
        title: variantTitle,
        usedSkus,
      });

      const [variant] = await tx
        .insert(variants)
        .values({
          product_id: productId,
          sku: uniqueSku,
          title: variantTitle,
          price_cents: sample?.price_cents ?? 0,
          compare_at_price_cents: sample?.compare_at_price_cents ?? null,
          position: nextPos++,
          status: "active",
        })
        .returning();

      createdVariants.push(variant);

      await tx.insert(variantOptionValues).values([
        { variant_id: variant.id, option_value_id: c.id },
        { variant_id: variant.id, option_value_id: newSizeVal.id },
      ]);

      await tx
        .insert(inventory)
        .values({
          variant_id: variant.id,
          stock_on_hand: 0,
          stock_reserved: 0,
        })
        .onConflictDoNothing();

      const qty = stockByColor[c.id] ?? 0;
      if (qty > 0) {
        await tx.execute(
          sql`select adjust_stock(
            ${variant.id}::uuid,
            ${qty}::integer,
            'restock'::text,
            null::text,
            ${cleanAdminId}::uuid
          ) as adjust_stock`,
        );
      }
    }

    return { sizeValueId: newSizeVal.id, variants: createdVariants };
  });
}

export interface UpdateColorParams {
  colorValueId: string;
  name?: string;
  hex?: string;
  priceCents?: number;
  compareAtPriceCents?: number | null;
}

/**
 * Actualiza nombre, hex o precio de un color.
 * Renombrar actualiza también el título de sus variantes.
 * Cambiar precio actualiza todas las variantes de ese color.
 */
export async function updateColor(
  dbOrTx: ProductColorsDbOrTx,
  {
    colorValueId,
    name,
    hex,
    priceCents,
    compareAtPriceCents,
  }: UpdateColorParams,
): Promise<schema.ProductOptionValue> {
  return await dbOrTx.transaction(async (tx) => {
    const [cv] = await tx
      .select()
      .from(productOptionValues)
      .where(eq(productOptionValues.id, colorValueId))
      .limit(1);

    if (!cv) {
      throw new CatalogError("Color no encontrado", "COLOR_NOT_FOUND");
    }

    let cleanName: string | undefined;
    if (name !== undefined) {
      cleanName = name.trim();
      if (!cleanName) {
        throw new CatalogError("El nombre del color es obligatorio", "COLOR_NAME_REQUIRED");
      }

      const [conflict] = await tx
        .select({ id: productOptionValues.id })
        .from(productOptionValues)
        .where(
          and(
            eq(productOptionValues.option_id, cv.option_id),
            sql`lower(${productOptionValues.value}) = ${cleanName.toLowerCase()}`,
            ne(productOptionValues.id, colorValueId),
          ),
        )
        .limit(1);

      if (conflict) {
        throw new CatalogError("Ya existe un color con ese nombre", "COLOR_NAME_CONFLICT");
      }
    }

    let cleanHex: string | null | undefined;
    if (hex !== undefined) {
      cleanHex = normalizeHex(hex);
      if (!cleanHex) {
        throw new CatalogError("El código de color hexadecimal no es válido", "COLOR_HEX_INVALID");
      }
    }

    if (priceCents !== undefined) {
      if (!Number.isInteger(priceCents) || priceCents < 0) {
        throw new CatalogError("El precio debe ser un número entero mayor o igual a 0", "PRICE_INVALID");
      }
    }

    if (compareAtPriceCents !== undefined && compareAtPriceCents !== null) {
      if (!Number.isInteger(compareAtPriceCents) || compareAtPriceCents < 0) {
        throw new CatalogError("El precio de comparación debe ser un número entero mayor o igual a 0", "COMPARE_AT_PRICE_INVALID");
      }

      let effPrice = priceCents;
      if (effPrice === undefined) {
        const [sample] = await tx
          .select({ price: variants.price_cents })
          .from(variants)
          .innerJoin(variantOptionValues, eq(variantOptionValues.variant_id, variants.id))
          .where(eq(variantOptionValues.option_value_id, colorValueId))
          .limit(1);
        effPrice = sample?.price ?? 0;
      }

      if (compareAtPriceCents <= effPrice) {
        throw new CatalogError("El precio de comparación debe ser mayor al precio", "COMPARE_AT_PRICE_LOWER");
      }
    }

    if (priceCents !== undefined && compareAtPriceCents === undefined) {
      const [higherCompare] = await tx
        .select({ compareAt: variants.compare_at_price_cents })
        .from(variants)
        .innerJoin(variantOptionValues, eq(variantOptionValues.variant_id, variants.id))
        .where(
          and(
            eq(variantOptionValues.option_value_id, colorValueId),
            sql`${variants.compare_at_price_cents} is not null and ${variants.compare_at_price_cents} <= ${priceCents}`,
          ),
        )
        .limit(1);

      if (higherCompare) {
        throw new CatalogError("El precio de comparación debe ser mayor al precio", "COMPARE_AT_PRICE_LOWER");
      }
    }

    // Actualizar product_option_values
    const povUpdates: { value?: string; swatch_hex?: string | null } = {};
    if (cleanName !== undefined) povUpdates.value = cleanName;
    if (cleanHex !== undefined) povUpdates.swatch_hex = cleanHex;

    let updatedCv = cv;
    if (Object.keys(povUpdates).length > 0) {
      const [u] = await tx
        .update(productOptionValues)
        .set(povUpdates)
        .where(eq(productOptionValues.id, colorValueId))
        .returning();
      updatedCv = u;
    }

    // Variantes de este color
    const colorVariants = await tx
      .select({
        id: variants.id,
        title: variants.title,
      })
      .from(variants)
      .innerJoin(variantOptionValues, eq(variantOptionValues.variant_id, variants.id))
      .where(eq(variantOptionValues.option_value_id, colorValueId));

    if (cleanName !== undefined && colorVariants.length > 0) {
      const variantIds = colorVariants.map((v) => v.id);
      const sizeLinks = await tx
        .select({
          variantId: variantOptionValues.variant_id,
          sizeValue: productOptionValues.value,
        })
        .from(variantOptionValues)
        .innerJoin(productOptionValues, eq(productOptionValues.id, variantOptionValues.option_value_id))
        .innerJoin(productOptions, eq(productOptions.id, productOptionValues.option_id))
        .where(
          and(
            inArray(variantOptionValues.variant_id, variantIds),
            eq(productOptions.name, SIZE_OPTION_NAME),
          ),
        );

      const sizeByVariantId = new Map(sizeLinks.map((s) => [s.variantId, s.sizeValue]));

      for (const v of colorVariants) {
        const sizeValue = sizeByVariantId.get(v.id);
        let nextTitle: string;
        if (sizeValue) {
          nextTitle = buildColorVariantTitle(cleanName, sizeValue);
        } else if (v.title.includes(" / ")) {
          const parts = v.title.split(" / ");
          parts[0] = cleanName;
          nextTitle = parts.join(" / ");
        } else {
          nextTitle = `${cleanName} / ${v.title}`;
        }

        await tx
          .update(variants)
          .set({ title: nextTitle, updated_at: sql`now()` })
          .where(eq(variants.id, v.id));
      }
    }

    if (priceCents !== undefined || compareAtPriceCents !== undefined) {
      const variantUpdates: Record<string, any> = { updated_at: sql`now()` };
      if (priceCents !== undefined) variantUpdates.price_cents = priceCents;
      if (compareAtPriceCents !== undefined) {
        variantUpdates.compare_at_price_cents = compareAtPriceCents;
      }

      if (colorVariants.length > 0) {
        await tx
          .update(variants)
          .set(variantUpdates)
          .where(
            inArray(
              variants.id,
              colorVariants.map((v) => v.id),
            ),
          );
      }
    }

    return updatedCv;
  });
}

/**
 * Pone status 'archived' a todas las variantes del color indicado (no borra filas).
 */
export async function archiveColor(
  dbOrTx: ProductColorsDbOrTx,
  { colorValueId }: { colorValueId: string },
): Promise<{ archivedVariantIds: string[] }> {
  return await dbOrTx.transaction(async (tx) => {
    const [cv] = await tx
      .select()
      .from(productOptionValues)
      .where(eq(productOptionValues.id, colorValueId))
      .limit(1);

    if (!cv) {
      throw new CatalogError("Color no encontrado", "COLOR_NOT_FOUND");
    }

    const linked = await tx
      .select({ id: variants.id })
      .from(variants)
      .innerJoin(variantOptionValues, eq(variantOptionValues.variant_id, variants.id))
      .where(eq(variantOptionValues.option_value_id, colorValueId));

    const ids = linked.map((v) => v.id);
    if (ids.length > 0) {
      await tx
        .update(variants)
        .set({ status: "archived", updated_at: sql`now()` })
        .where(inArray(variants.id, ids));
    }

    return { archivedVariantIds: ids };
  });
}

export interface SetImageColorParams {
  imageId: string;
  colorValueId: string | null;
}

/**
 * Asigna o desasigna el color a una imagen, validando que ambos pertenezcan al mismo producto.
 */
export async function setImageColor(
  dbOrTx: ProductColorsDbOrTx,
  { imageId, colorValueId }: SetImageColorParams,
): Promise<schema.ProductImage> {
  return await dbOrTx.transaction(async (tx) => {
    const [image] = await tx
      .select()
      .from(productImages)
      .where(eq(productImages.id, imageId))
      .limit(1);

    if (!image) {
      throw new CatalogError("Imagen no encontrada", "IMAGE_NOT_FOUND");
    }

    if (colorValueId !== null) {
      const [colorVal] = await tx
        .select({
          id: productOptionValues.id,
          productId: productOptions.product_id,
        })
        .from(productOptionValues)
        .innerJoin(productOptions, eq(productOptions.id, productOptionValues.option_id))
        .where(eq(productOptionValues.id, colorValueId))
        .limit(1);

      if (!colorVal) {
        throw new CatalogError("Color no encontrado", "COLOR_NOT_FOUND");
      }

      if (colorVal.productId !== image.product_id) {
        throw new CatalogError(
          "La imagen y el color no pertenecen al mismo producto",
          "IMAGE_COLOR_MISMATCH",
        );
      }
    }

    const [updated] = await tx
      .update(productImages)
      .set({ color_value_id: colorValueId })
      .where(eq(productImages.id, imageId))
      .returning();

    return updated;
  });
}

export interface ProductColorVariantItem {
  id: string;
  size: string;
  stockAvailable: number;
  trackInventory: boolean;
  allowBackorder: boolean;
}

export interface ProductColorItem {
  id: string;
  name: string;
  hex: string | null;
  position: number;
  priceCents: number;
  compareAtPriceCents: number | null;
  imageIds: string[];
  variants: ProductColorVariantItem[];
}

export interface ProductColorDataResult {
  colors: ProductColorItem[];
  sizes: string[];
  unassignedImageIds: string[];
  imagesWithoutColor: string[];
}

/**
 * Retorna los datos agrupados de colores y variantes para tienda y admin sin N+1.
 */
export async function getProductColorData(
  dbOrTx: ProductColorsDbOrTx,
  productId: string,
): Promise<ProductColorDataResult> {
  const options = await dbOrTx
    .select()
    .from(productOptions)
    .where(eq(productOptions.product_id, productId));

  const colorOption = options.find((o) => o.name === COLOR_OPTION_NAME);
  const sizeOption = options.find((o) => o.name === SIZE_OPTION_NAME);

  if (!colorOption) {
    const images = await dbOrTx
      .select({ id: productImages.id })
      .from(productImages)
      .where(eq(productImages.product_id, productId))
      .orderBy(asc(productImages.position));

    const imageIds = images.map((i) => i.id);
    return {
      colors: [],
      sizes: [],
      unassignedImageIds: imageIds,
      imagesWithoutColor: imageIds,
    };
  }

  // 1. Valores de opciones
  const optionIds = [colorOption.id, sizeOption?.id].filter((id): id is string => Boolean(id));
  const optionValues = await dbOrTx
    .select()
    .from(productOptionValues)
    .where(inArray(productOptionValues.option_id, optionIds))
    .orderBy(asc(productOptionValues.position));

  const colorValues = optionValues.filter((v) => v.option_id === colorOption.id);
  const sizeValues = sizeOption ? optionValues.filter((v) => v.option_id === sizeOption.id) : [];
  const sizeValueMap = new Map(sizeValues.map((sv) => [sv.id, sv]));

  // 2. Variantes activas con inventario
  const activeVariants = await dbOrTx
    .select({
      id: variants.id,
      title: variants.title,
      price_cents: variants.price_cents,
      compare_at_price_cents: variants.compare_at_price_cents,
      track_inventory: variants.track_inventory,
      allow_backorder: variants.allow_backorder,
      position: variants.position,
      stock_available: inventory.stock_available,
    })
    .from(variants)
    .leftJoin(inventory, eq(inventory.variant_id, variants.id))
    .where(
      and(
        eq(variants.product_id, productId),
        eq(variants.status, "active"),
      ),
    )
    .orderBy(asc(variants.position));

  const variantIds = activeVariants.map((v) => v.id);

  // 3. Mapeo variante <-> valores de opción
  const vovs = variantIds.length > 0
    ? await dbOrTx
        .select()
        .from(variantOptionValues)
        .where(inArray(variantOptionValues.variant_id, variantIds))
    : [];

  const variantColorMap = new Map<string, string>();
  const variantSizeMap = new Map<string, string>();
  for (const row of vovs) {
    if (colorValues.some((cv) => cv.id === row.option_value_id)) {
      variantColorMap.set(row.variant_id, row.option_value_id);
    } else if (sizeValues.some((sv) => sv.id === row.option_value_id)) {
      variantSizeMap.set(row.variant_id, row.option_value_id);
    }
  }

  // 4. Imágenes del producto
  const images = await dbOrTx
    .select()
    .from(productImages)
    .where(eq(productImages.product_id, productId))
    .orderBy(asc(productImages.position));

  // Colores activos (aquellos con al menos una variante activa)
  const activeColorValueIds = new Set(variantColorMap.values());
  const activeColorValues = colorValues.filter((cv) => activeColorValueIds.has(cv.id));

  // Tallas activas ordenadas
  const activeSizeValueIds = new Set(variantSizeMap.values());
  const activeSizeValues = sizeValues.filter((sv) => activeSizeValueIds.has(sv.id));
  const sizes = activeSizeValues.map((sv) => sv.value);

  // Construcción del array de colores
  const colors: ProductColorItem[] = [];
  for (const cv of activeColorValues) {
    const variantsForColor = activeVariants.filter(
      (v) => variantColorMap.get(v.id) === cv.id,
    );

    const firstVariant = variantsForColor[0];
    const colorImageIds = images
      .filter((img) => img.color_value_id === cv.id)
      .map((img) => img.id);

    const variantItems: ProductColorVariantItem[] = variantsForColor.map((v) => {
      const sizeValId = variantSizeMap.get(v.id);
      const sizeName = sizeValId
        ? (sizeValueMap.get(sizeValId)?.value ?? "")
        : (v.title.includes(" / ") ? v.title.split(" / ")[1] : v.title);
      return {
        id: v.id,
        size: sizeName,
        stockAvailable: v.stock_available ?? 0,
        trackInventory: v.track_inventory,
        allowBackorder: v.allow_backorder,
      };
    });

    variantItems.sort((a, b) => {
      const posA = sizeValues.findIndex((s) => s.value === a.size);
      const posB = sizeValues.findIndex((s) => s.value === b.size);
      if (posA !== -1 && posB !== -1) return posA - posB;
      return 0;
    });

    colors.push({
      id: cv.id,
      name: cv.value,
      hex: cv.swatch_hex,
      position: cv.position,
      priceCents: firstVariant?.price_cents ?? 0,
      compareAtPriceCents: firstVariant?.compare_at_price_cents ?? null,
      imageIds: colorImageIds,
      variants: variantItems,
    });
  }

  const unassignedImageIds = images
    .filter((img) => !img.color_value_id)
    .map((img) => img.id);

  return {
    colors,
    sizes,
    unassignedImageIds,
    imagesWithoutColor: unassignedImageIds,
  };
}
