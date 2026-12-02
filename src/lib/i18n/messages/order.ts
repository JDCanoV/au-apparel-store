const en = {
  metaTitle: "Order {orderRef}",
  title: "Order {orderRef}",
  backToShop: "Back to shop",
  thankYou: "Thank you for your purchase{customerName}.",
  status: {
    pending: "Payment pending",
    paid: "Paid",
    cancelled: "Cancelled / Expired",
    refunded: "Refunded",
  },
  bank: {
    title: "Bank Transfer Details (AUD)",
    subtitle:
      "Please complete your transfer before the payment deadline to confirm your order. Stock is reserved until then.",
    requiredReference: "Required reference",
    requiredReferenceNotice:
      "It is essential to include this reference in your transfer so we can match your payment.",
    accountHolder: "Account holder",
    bsb: "BSB",
    accountNumber: "Account number",
    payId: "PayID",
    exactAmount: "Exact amount",
    deadline: "Payment deadline",
    instructions: "Instructions",
    deadlineTimezone: "(Sydney time)",
    deadlineFallback: "24 hours from order placement (Sydney time)",
  },
  whatsapp: {
    button: "Send receipt via WhatsApp",
    notice:
      "Clicking will open WhatsApp with a pre-filled message including your order reference.",
    messageTemplate:
      "Hi, I am attaching the bank transfer receipt for order {orderRef} for a total of {total}.",
  },
  items: {
    title: "Order items",
    sku: "SKU",
    unit: "unit",
    units: "units",
    each: "each",
  },
  totals: {
    title: "Totals",
    subtotal: "Subtotal",
    discount: "Discount",
    shipping: "Shipping ({method})",
    standard: "Standard",
    express: "Express",
    pickup: "Pick up",
    free: "Free",
    grandTotal: "Total (AUD)",
    giftCard: "Gift card",
    totalToTransfer: "Total to transfer",
    gstIncluded: "Includes {gst} of GST (10%)",
  },
  shippingAddress: {
    title: "Delivery address",
    phone: "Tel",
  },
  pickup: {
    title: "Pick up",
    pickUpAt: "Pick up at: {address}",
    addressUnavailable: "Pick up address unavailable. Contact us via WhatsApp.",
  },
  processing: {
    metaTitle: "Processing payment",
    title: "We are confirming your payment",
    description:
      "If your payment was successful, you will receive a confirmation email within a few minutes. Please do not close this window if your payment is still processing.",
    session: "Session: {sessionId}",
    backToShop: "Back to shop",
  },
};

const es: typeof en = {
  metaTitle: "Pedido {orderRef}",
  title: "Pedido {orderRef}",
  backToShop: "Volver a la tienda",
  thankYou: "Gracias por tu compra{customerName}.",
  status: {
    pending: "Pendiente de pago",
    paid: "Pagado",
    cancelled: "Cancelado / Vencido",
    refunded: "Reembolsado",
  },
  bank: {
    title: "Datos para la transferencia bancaria (AUD)",
    subtitle:
      "Por favor realiza la transferencia antes de la fecha límite para confirmar tu pedido. El stock quedará reservado hasta entonces.",
    requiredReference: "Referencia obligatoria",
    requiredReferenceNotice:
      "Es indispensable incluir esta referencia en la transferencia para asociar tu pago.",
    accountHolder: "Titular de la cuenta",
    bsb: "BSB",
    accountNumber: "Número de cuenta",
    payId: "PayID",
    exactAmount: "Monto exacto",
    deadline: "Fecha límite de pago",
    instructions: "Instrucciones",
    deadlineTimezone: "(hora de Sidney)",
    deadlineFallback: "24 horas desde la realización del pedido (hora de Sidney)",
  },
  whatsapp: {
    button: "Enviar comprobante por WhatsApp",
    notice:
      "Al hacer clic se abrirá WhatsApp con el mensaje preconfigurado incluyendo tu referencia de pedido.",
    messageTemplate:
      "Hola, adjunto el comprobante de transferencia para el pedido {orderRef} por un total de {total}.",
  },
  items: {
    title: "Artículos pedidos",
    sku: "SKU",
    unit: "unidad",
    units: "unidades",
    each: "c/u",
  },
  totals: {
    title: "Totales",
    subtotal: "Subtotal",
    discount: "Descuento",
    shipping: "Envío ({method})",
    standard: "Standard",
    express: "Express",
    pickup: "Recoger el pedido",
    free: "Gratis",
    grandTotal: "Total (AUD)",
    giftCard: "Tarjeta de regalo",
    totalToTransfer: "Total a transferir",
    gstIncluded: "Incluye {gst} de GST (10%)",
  },
  shippingAddress: {
    title: "Dirección de entrega",
    phone: "Tel",
  },
  pickup: {
    title: "Recoger el pedido",
    pickUpAt: "Recoger en: {address}",
    addressUnavailable: "Dirección de recogida no disponible. Contáctanos por WhatsApp.",
  },
  processing: {
    metaTitle: "Procesando pago",
    title: "Estamos confirmando tu pago",
    description:
      "Si el pago se acreditó, vas a recibir el email de confirmación en unos minutos. No cierres esta ventana si el pago sigue en proceso.",
    session: "Sesión: {sessionId}",
    backToShop: "Volver a la tienda",
  },
};

export const orderMessages = { en, es };
export type OrderMessages = typeof en;
