export const metadata = { title: "Admin" };

/**
 * Placeholder del panel de administración.
 * Fase 2: pedidos + fulfillments, ajustes de stock y matriz de variantes.
 * Regla del proyecto: toda escritura pasa por server actions con verificación
 * de rol; el stock se modifica SOLO con las funciones SQL de stock.
 */
export default function AdminPage() {
  const phases = [
    "Pedidos: listado, detalle, cambio de fulfillment_status, timeline (order_events)",
    "Fulfillments: crear envío parcial, carrier + tracking (Australia Post / Sendle)",
    "Inventario: ajustes con adjust_stock() y visor de inventory_movements",
    "Productos: matriz de variantes (talla × color), imágenes y precios",
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
      <p className="max-w-2xl text-sm text-neutral-600">
        Este panel aún no está protegido ni implementado. Antes de construirlo: habilitar Supabase
        Auth con 2FA, verificar el rol en cada server action y nunca usar la service_role key en el
        cliente.
      </p>
      <section className="rounded border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-neutral-500">
          Backlog del panel
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700">
          {phases.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
