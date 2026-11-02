import Link from "next/link";

import { logout } from "@/actions/admin-auth";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  const admin = await requireAdmin();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Admin
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Hola, {admin.email}
          </p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 shadow-xs hover:bg-neutral-50"
          >
            Cerrar sesión
          </button>
        </form>
      </div>

      <nav className="flex gap-4">
        <Link
          href="/admin/products"
          className="text-sm font-medium text-neutral-900 underline hover:text-neutral-700"
        >
          Productos
        </Link>
        <Link
          href="/admin/orders"
          className="text-sm font-medium text-neutral-900 underline hover:text-neutral-700"
        >
          Pedidos
        </Link>
        <Link
          href="/admin/shipping"
          className="text-sm font-medium text-neutral-900 underline hover:text-neutral-700"
        >
          Envíos
        </Link>
      </nav>
    </div>
  );
}
