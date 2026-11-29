const en = {
  sections: {
    contact: "Contact",
    delivery: "Delivery",
    shipping: "Shipping Address",
    shippingMethod: "Shipping Method",
    summary: "Order Summary",
  },
  delivery: {
    shipping: "Shipping",
    pickup: "Pick up",
    pickupLocation: "Pick up point",
    pickupNotice: "Free — pick up your order at the location above once payment is confirmed.",
  },
  fields: {
    customerName: "Name",
    customerNamePlaceholder: "Sarah Jenkins",
    whatsapp: "Mobile",
    whatsappPlaceholder: "0412 345 678",
    whatsappHelp: "e.g. 0412 345 678",
    addressLine1: "Address",
    addressLine1Placeholder: "123 George St",
    suburb: "Suburb",
    suburbPlaceholder: "Manly",
    city: "City",
    cityPlaceholder: "Sydney",
    postcode: "Postcode",
    postcodePlaceholder: "2000",
    postcodeHelp: "4 digits for Australia",
    giftCard: "Gift card",
    giftCardPlaceholder: "XXXX-XXXX-XXXX-XXXX",
  },
  giftCard: {
    apply: "Apply",
    applying: "Applying...",
    remove: "Remove",
    applied: "Gift card applied",
    invalidOrEmpty: "The code is invalid or the card has no balance",
    balance: "Available: {amount}",
  },
  shipping: {
    standard: "Standard (2-6 business days)",
    free: "Free",
    freeShippingUnlocked: "Free shipping unlocked",
    addItemsForFreeShipping: "Add {count} more item(s) for free shipping",
  },
  summary: {
    title: "Summary",
    subtotal: "Subtotal",
    shipping: "Estimated shipping",
    total: "Estimated total",
    giftCard: "Gift card",
    totalToTransfer: "Total to transfer",
    free: "Free",
    gstIncluded: "Includes {gst} of GST (10%)",
    approximateReference: "Approximate reference. Charged in AUD.",
  },
  submit: {
    idle: "Confirm order with bank transfer",
    idleGiftCard: "Pay with gift card",
    pending: "Confirming order...",
    notice:
      "Upon placing your order, stock is reserved for 24 hours. You will receive bank transfer details to complete payment in AUD.",
  },
  validation: {
    customerNameRequired: "Enter your name",
    whatsappInvalid:
      "Enter a valid mobile number (e.g. 0412 345 678)",
    line1Required: "Enter your street address",
    suburbRequired: "Enter your suburb",
    cityRequired: "Enter your city",
    postcodeAuRequired: "Postcode for Australia is required and must have 4 digits",
  },
  errors: {
    formInvalid: "Please check the information entered in the form.",
    emptyCart: "Your bag is empty.",
    stockUnavailable:
      "Insufficient stock for {product} ({variant}). Available: {count}.",
    noShippingCoverage: "Shipping is not available at this time.",
    pickupUnavailable: "Store pickup is not available at this time.",
    stockInsufficient:
      "Insufficient stock to complete purchase. Please refresh your bag and try again.",
  },
};

const es: typeof en = {
  sections: {
    contact: "Contacto",
    delivery: "Entrega",
    shipping: "Dirección de envío",
    shippingMethod: "Método de envío",
    summary: "Resumen",
  },
  delivery: {
    shipping: "Envío",
    pickup: "Recoger el pedido",
    pickupLocation: "Punto de recogida",
    pickupNotice: "Gratis — recoge tu pedido en la dirección indicada una vez confirmado el pago.",
  },
  fields: {
    customerName: "Nombre",
    customerNamePlaceholder: "Juan Pérez",
    whatsapp: "Celular",
    whatsappPlaceholder: "0412 345 678",
    whatsappHelp: "ej: 0412 345 678",
    addressLine1: "Dirección",
    addressLine1Placeholder: "123 George St",
    suburb: "Suburbio",
    suburbPlaceholder: "Manly",
    city: "Ciudad",
    cityPlaceholder: "Sydney",
    postcode: "Código postal",
    postcodePlaceholder: "2000",
    postcodeHelp: "4 dígitos para Australia",
    giftCard: "Tarjeta de regalo",
    giftCardPlaceholder: "XXXX-XXXX-XXXX-XXXX",
  },
  giftCard: {
    apply: "Aplicar",
    applying: "Aplicando...",
    remove: "Quitar",
    applied: "Tarjeta de regalo aplicada",
    invalidOrEmpty: "El código no es válido o la tarjeta no tiene saldo",
    balance: "Disponible: {amount}",
  },
  shipping: {
    standard: "Standard (2-6 días hábiles)",
    free: "Gratis",
    freeShippingUnlocked: "Envío gratis desbloqueado",
    addItemsForFreeShipping: "Agrega {count} prenda(s) más para envío gratis",
  },
  summary: {
    title: "Resumen",
    subtotal: "Subtotal",
    shipping: "Envío estimado",
    total: "Total estimado",
    giftCard: "Tarjeta de regalo",
    totalToTransfer: "Total a transferir",
    free: "Gratis",
    gstIncluded: "Incluye {gst} de GST (10%)",
    approximateReference: "Referencia aproximada. Se cobra en AUD.",
  },
  submit: {
    idle: "Confirmar pedido por transferencia",
    idleGiftCard: "Pagar con tarjeta de regalo",
    pending: "Confirmando pedido...",
    notice:
      "Al confirmar el pedido reservamos el stock por 24 horas y te mostramos los datos bancarios para realizar la transferencia en AUD.",
  },
  validation: {
    customerNameRequired: "Ingresa tu nombre",
    whatsappInvalid:
      "Ingresa un número de celular válido (ej: 0412 345 678)",
    line1Required: "Ingresa la dirección",
    suburbRequired: "Ingresa tu suburbio",
    cityRequired: "Ingresa tu ciudad",
    postcodeAuRequired:
      "El código postal para Australia es obligatorio y debe tener 4 dígitos",
  },
  errors: {
    formInvalid: "Por favor revisa los datos ingresados en el formulario.",
    emptyCart: "Tu carrito está vacío.",
    stockUnavailable:
      "Sin stock suficiente de {product} ({variant}). Disponible: {count}.",
    noShippingCoverage: "El envío no está disponible en este momento.",
    pickupUnavailable: "La recogida en tienda no está disponible en este momento.",
    stockInsufficient:
      "Sin stock suficiente para completar la compra. Actualiza el carrito e intenta de nuevo.",
  },
};

export const checkoutMessages = { en, es };
export type CheckoutMessages = typeof en;
