const en = {
  announcementStrong: "FREE SHIPPING",
  announcementRest: "on orders of {count} or more items",
  nav: {
    shop: "Shop",
    newIn: "New in",
    cart: "Cart",
    menu: "Menu",
  },
  switcher: {
    label: "Language",
    en: "EN",
    es: "ES",
  },
  cart: {
    label: "Cart",
    count: "{count} items in cart",
  },
  footer: {
    tagline: "Minimalist fashion essentials for Australia. Timeless design, mindful quality.",
    shopTitle: "Shop",
    allProducts: "All Products",
    newIn: "New in",
    giftCards: "Gift cards",
    helpTitle: "Help",
    whatsappContact: "Contact via WhatsApp",
    returnsNotice: "Returns & refunds per Australian Consumer Law.",
    paymentsTitle: "Payments",
    paymentsDesc: "Bank transfer in AUD, GST included.",
    copyright: "© {year} AU Apparel",
    admin: "Admin",
    dbWarning:
      "DATABASE_URL sin configurar: copiá .env.example a .env.local para activar catálogo y checkout.",
  },
  whatsapp: {
    buttonLabel: "Chat on WhatsApp",
  },
};

const es: typeof en = {
  announcementStrong: "ENVÍO GRATIS",
  announcementRest: "por la compra de {count} o más prendas",
  nav: {
    shop: "Tienda",
    newIn: "Novedades",
    cart: "Carrito",
    menu: "Menú",
  },
  switcher: {
    label: "Idioma",
    en: "EN",
    es: "ES",
  },
  cart: {
    label: "Carrito",
    count: "{count} artículos en el carrito",
  },
  footer: {
    tagline: "Esenciales de moda minimalista para Australia. Diseño atemporal, calidad consciente.",
    shopTitle: "Tienda",
    allProducts: "Todos los productos",
    newIn: "Novedades",
    giftCards: "Tarjetas de regalo",
    helpTitle: "Ayuda",
    whatsappContact: "Contacto por WhatsApp",
    returnsNotice: "Devoluciones y reembolsos según la Australian Consumer Law.",
    paymentsTitle: "Pagos",
    paymentsDesc: "Transferencia bancaria en AUD, GST incluido.",
    copyright: "© {year} AU Apparel",
    admin: "Admin",
    dbWarning:
      "DATABASE_URL sin configurar: copiá .env.example a .env.local para activar catálogo y checkout.",
  },
  whatsapp: {
    buttonLabel: "Contactar por WhatsApp",
  },
};

export const commonMessages = { en, es };
export type CommonMessages = typeof en;
