const en = {
  brand: "María Antonia AU · Admin",
  nav: {
    home: "Home",
    orders: "Orders",
    products: "Products",
    categories: "Categories",
    giftCards: "Gift cards",
    shipping: "Shipping",
    viewStore: "View store",
    logout: "Log out",
  },
  aria: {
    adminNav: "Admin navigation",
    pendingOrdersCount: "{count} pending orders",
  },
};

const es: typeof en = {
  brand: "María Antonia AU · Admin",
  nav: {
    home: "Inicio",
    orders: "Pedidos",
    products: "Productos",
    categories: "Categorías",
    giftCards: "Tarjetas",
    shipping: "Envíos",
    viewStore: "Ver tienda",
    logout: "Cerrar sesión",
  },
  aria: {
    adminNav: "Navegación del admin",
    pendingOrdersCount: "{count} pedidos pendientes",
  },
};

export const adminNavMessages = { en, es };
export type AdminNavMessages = typeof en;
