const en = {
  sectionTitle: "ADMIN DASHBOARD",
  title: "What needs your attention",
  subtitle: "Daily summary and pending tasks for your store.",
  metrics: {
    todaySales: "Sales today",
    last7DaysSales: "Last 7 days",
    activeProducts: "Active products",
  },
  pendingOrders: {
    title: "Orders to confirm",
    countBadge: "{count} pending",
    viewAll: "View all",
    empty: "You have no orders to confirm",
    order: "Order",
    customer: "Customer",
    total: "Total",
    time: "Placed / Reservation",
    createdAgo: "Placed {time}",
    expiresAt: "Expires {time}",
    expiredSuffix: "(expired)",
    review: "Review",
  },
  stock: {
    title: "Stock",
    empty: "All products in stock",
    soldOutBadge: "Out of stock",
    lowStockBadge: "{count} left",
    product: "Product",
    variant: "Variant",
    available: "Available",
    edit: "Edit product",
  },
};

const es: typeof en = {
  sectionTitle: "PANEL DE ADMINISTRACIÓN",
  title: "Qué necesita tu atención",
  subtitle: "Resumen del día y tareas pendientes de tu tienda.",
  metrics: {
    todaySales: "Ventas de hoy",
    last7DaysSales: "Últimos 7 días",
    activeProducts: "Productos activos",
  },
  pendingOrders: {
    title: "Pedidos por confirmar",
    countBadge: "{count} pendientes",
    viewAll: "Ver todos",
    empty: "No tienes pedidos por confirmar",
    order: "Pedido",
    customer: "Cliente",
    total: "Total",
    time: "Creación / Reserva",
    createdAgo: "Creado {time}",
    expiresAt: "Vence {time}",
    expiredSuffix: "(vencido)",
    review: "Revisar",
  },
  stock: {
    title: "Stock",
    empty: "Todo tiene stock",
    soldOutBadge: "Agotado",
    lowStockBadge: "{count} disponibles",
    product: "Producto",
    variant: "Variante",
    available: "Disponible",
    edit: "Editar producto",
  },
};

export const adminDashboardMessages = { en, es };
export type AdminDashboardMessages = typeof en;
