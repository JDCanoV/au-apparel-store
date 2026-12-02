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
    returnsLink: "Returns & exchanges",
    shippingLink: "Shipping & pick up",
    termsLink: "Terms & conditions",
    privacyLink: "Privacy policy",
    abn: "ABN {abn}",
    paymentsTitle: "Payments",
    paymentsDesc: "Bank transfer in AUD.",
    copyright: "© {year} María Antonia AU",
    instagram: "Follow us on Instagram",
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
    returnsLink: "Cambios y devoluciones",
    shippingLink: "Envíos y recogida",
    termsLink: "Términos y condiciones",
    privacyLink: "Política de privacidad",
    abn: "ABN {abn}",
    paymentsTitle: "Pagos",
    paymentsDesc: "Transferencia bancaria en AUD.",
    copyright: "© {year} María Antonia AU",
    instagram: "Síguenos en Instagram",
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
