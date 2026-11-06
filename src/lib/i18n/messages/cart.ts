const en = {
  title: "Your bag",
  empty: {
    title: "Your bag is empty",
    description: "Explore our collection and add your favorite pieces.",
    continueShopping: "Continue shopping",
  },
  items: {
    heading: "Items in bag",
    quantity: "Qty",
    quantityAria: "Quantity for {title}",
    decreaseQuantity: "Decrease quantity of {title}",
    increaseQuantity: "Increase quantity of {title}",
    remove: "Remove",
    removeAria: "Remove {title} from bag",
    noImage: "No image",
    each: "each",
  },
  summary: {
    title: "Order summary",
    subtotal: "Subtotal",
    approximateReference: "Approximate reference. Charged in AUD.",
    gstIncluded: "Prices in AUD, GST included",
  },
  dbNotConfigured: "Configure DATABASE_URL to use the cart.",
  errors: {
    variantUnavailable: "Variant does not exist or is not available.",
    noActiveCart: "No active cart.",
    itemNotBelong: "Item does not belong to your cart.",
  },
};

const es: typeof en = {
  title: "Tu carrito",
  empty: {
    title: "Tu carrito está vacío",
    description: "Explorá nuestra colección y encontrá tus nuevas prendas favoritas.",
    continueShopping: "Seguir comprando",
  },
  items: {
    heading: "Artículos en el carrito",
    quantity: "Cant.",
    quantityAria: "Cantidad de {title}",
    decreaseQuantity: "Disminuir cantidad de {title}",
    increaseQuantity: "Aumentar cantidad de {title}",
    remove: "Quitar",
    removeAria: "Quitar {title} del carrito",
    noImage: "Sin imagen",
    each: "c/u",
  },
  summary: {
    title: "Resumen del pedido",
    subtotal: "Subtotal",
    approximateReference: "Referencia aproximada. Se cobra en AUD.",
    gstIncluded: "Precios en AUD, GST incluido",
  },
  dbNotConfigured: "Configurá DATABASE_URL para usar el carrito.",
  errors: {
    variantUnavailable: "La variante no existe o no está disponible.",
    noActiveCart: "No hay carrito activo.",
    itemNotBelong: "El ítem no pertenece a tu carrito.",
  },
};

export const cartMessages = { en, es };
export type CartMessages = typeof en;
