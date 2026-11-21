const en = {
  title: "Shop all",
  subtitle: "Timeless minimalist apparel crafted for Australian living.",
  referenceNotice: "Approximate reference. Charged in AUD.",
  badges: {
    new: "New",
    soldOut: "Sold out",
  },
  price: {
    from: "From {price}",
  },
  colorsAvailable: "Available in {count} colors",
  colorsAvailableSingle: "Available in 1 color",
  categoriesNavAriaLabel: "Filter by category",
  allCategories: "All",
  emptyCategoryTitle: "No products found",
  emptyCategoryDesc: "There are no active products in {category} at the moment.",
  viewAllProducts: "View all products",
  categoryNotFoundNotice:
    "The selected category was not found or is unavailable. Showing all products.",
  pagination: {
    navAriaLabel: "Pagination",
    previous: "Previous",
    next: "Next",
    page: "Page {page}",
    pageTitle: "Page {page}",
    pageOf: "Page {current} of {total}",
    showingRange: "Showing {from}–{to} of {total} products",
    showingAll: "Showing all {total} products",
  },
  setup: {
    dbNotConfiguredTitle: "Catalog unavailable",
    dbNotConfiguredDesc:
      "DATABASE_URL is not configured in .env.local. Please check your configuration.",
    emptyTitle: "No products",
    emptyDesc:
      "No products found in the catalog. Add products from the admin or run the catalog seed.",
  },
};

const es: typeof en = {
  title: "Toda la tienda",
  subtitle: "Prendas minimalistas y atemporales diseñadas para Australia.",
  referenceNotice: "Referencia aproximada. Se cobra en AUD.",
  badges: {
    new: "Nuevo",
    soldOut: "Agotado",
  },
  price: {
    from: "Desde {price}",
  },
  colorsAvailable: "Disponible en {count} colores",
  colorsAvailableSingle: "Disponible en 1 color",
  categoriesNavAriaLabel: "Filtrar por categoría",
  allCategories: "Todo",
  emptyCategoryTitle: "Sin productos",
  emptyCategoryDesc: "No hay productos activos en {category} en este momento.",
  viewAllProducts: "Ver todos los productos",
  categoryNotFoundNotice:
    "La categoría seleccionada no existe o no está disponible. Mostrando todos los productos.",
  pagination: {
    navAriaLabel: "Paginación",
    previous: "Anterior",
    next: "Siguiente",
    page: "Página {page}",
    pageTitle: "Página {page}",
    pageOf: "Página {current} de {total}",
    showingRange: "Mostrando {from}–{to} de {total} productos",
    showingAll: "Mostrando todos los {total} productos",
  },
  setup: {
    dbNotConfiguredTitle: "Catálogo no disponible",
    dbNotConfiguredDesc:
      "Falta configurar DATABASE_URL en .env.local y aplicar la migración supabase/migrations/0001_init.sql.",
    emptyTitle: "Sin productos",
    emptyDesc:
      "Aplicaste la migración pero la tabla products está vacía. Corré el seed de catálogo o cargá productos desde el admin.",
  },
};

export const shopMessages = { en, es };
export type ShopMessages = typeof en;
