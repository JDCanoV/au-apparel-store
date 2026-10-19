import Link from "next/link";

export const metadata = { title: "Procesando pago" };

/**
 * Página de retorno del checkout. NO confirma el pago: la confirmación
 * ocurre en el webhook. Aquí solo mostramos un estado transitorio.
 * TODO(fase 2): consultar el estado real de la orden por session_id
 * (polling corto) y redirigir a /orders/[ref] cuando esté paid.
 */
export default async function ProcessingPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id } = await searchParams;

  return (
    <div className="mx-auto max-w-lg space-y-4 rounded border border-neutral-200 bg-white p-6 text-center">
      <h1 className="text-xl font-semibold">Estamos confirmando tu pago</h1>
      <p className="text-sm text-neutral-600">
        Si el pago se acreditó, vas a recibir el email de confirmación en unos minutos. No cierres
        esta ventana si el pago sigue en proceso.
      </p>
      {session_id && (
        <p className="break-all text-xs text-neutral-400">Sesión: {session_id}</p>
      )}
      <Link href="/shop" className="inline-block text-sm underline">
        Volver al shop
      </Link>
    </div>
  );
}
