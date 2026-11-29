const en = {
  back: "Back",
  breadcrumb: {
    shop: "Shop",
  },
  purchase: {
    variant: "Variant",
    color: "Color",
    size: "Size",
    quantity: "Quantity",
    decreaseQuantity: "Decrease quantity",
    increaseQuantity: "Increase quantity",
    addToCart: "Add to cart",
    adding: "Adding...",
    added: "Added to cart",
    viewCart: "View cart",
    soldOut: "Sold out",
    outOfStock: "Out of stock",
    onlyLeft: "Only {count} left",
    errorAdding: "Could not add to cart. Please try again.",
  },
  shippingNudge: {
    emptyWithSaving: "Get {min} items and shipping is FREE (save {saving})",
    empty: "Get {min} items and shipping is FREE",
    progressWithSaving:
      "You have {count} in your cart. Add {remaining} more and shipping is FREE (save {saving})",
    progress:
      "You have {count} in your cart. Add {remaining} more and shipping is FREE",
    unlocked: "Your shipping is already FREE! 🎉",
  },
  gallery: {
    thumbnailAria: "View image {index} of {total}",
    imageCounter: "{current} / {total}",
    noImage: "No image available",
    carousel: "carousel",
    previousImage: "Previous image",
    nextImage: "Next image",
  },
  details: {
    descriptionTitle: "Description",
    noDescription: "No description available.",
    shippingPaymentTitle: "Shipping & payment",
    shippingPaymentContent:
      "Bank transfer in AUD, GST included. Orders are dispatched once payment is confirmed.",
  },
  whatsapp: {
    askOnWhatsApp: "Ask on WhatsApp",
    message: "Hi, I have a question about {title}",
  },
};

const es: typeof en = {
  back: "Volver",
  breadcrumb: {
    shop: "Tienda",
  },
  purchase: {
    variant: "Variante",
    color: "Color",
    size: "Talla",
    quantity: "Cantidad",
    decreaseQuantity: "Disminuir cantidad",
    increaseQuantity: "Aumentar cantidad",
    addToCart: "Agregar al carrito",
    adding: "Agregando...",
    added: "Agregado al carrito",
    viewCart: "Ver carrito",
    soldOut: "Agotado",
    outOfStock: "Sin stock",
    onlyLeft: "Quedan {count}",
    errorAdding: "No se pudo agregar al carrito. Por favor intenta de nuevo.",
  },
  shippingNudge: {
    emptyWithSaving: "Lleva {min} prendas y tu envío es GRATIS (ahorras {saving})",
    empty: "Lleva {min} prendas y tu envío es GRATIS",
    progressWithSaving:
      "Ya tienes {count} en tu carrito. Lleva {remaining} más y tu envío es GRATIS (ahorras {saving})",
    progress:
      "Ya tienes {count} en tu carrito. Lleva {remaining} más y tu envío es GRATIS",
    unlocked: "¡Tu envío ya es GRATIS! 🎉",
  },
  gallery: {
    thumbnailAria: "Ver imagen {index} de {total}",
    imageCounter: "{current} / {total}",
    noImage: "Sin imagen disponible",
    carousel: "carrusel",
    previousImage: "Imagen anterior",
    nextImage: "Imagen siguiente",
  },
  details: {
    descriptionTitle: "Descripción",
    noDescription: "Sin descripción disponible.",
    shippingPaymentTitle: "Envío y pago",
    shippingPaymentContent:
      "Transferencia bancaria en AUD, GST incluido. Se envía al confirmar el pago.",
  },
  whatsapp: {
    askOnWhatsApp: "Consultar por WhatsApp",
    message: "Hola, tengo una consulta sobre {title}",
  },
};

export const productMessages = { en, es };
export type ProductMessages = typeof en;
