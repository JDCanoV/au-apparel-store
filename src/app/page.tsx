import Link from "next/link";

import { isDbConfigured, isStripeConfigured } from "@/lib/env";

export default function HomePage() {
  const steps = [
    { label: "Esquema PostgreSQL aplicado (28 tablas, RLS, funciones de stock)", done: isDbConfigured },
    { label: "Drizzle + postgres.js conectados al pooler de Supabase", done: isDbConfigured },
    { label: "Catálogo público (/shop) leyendo de la DB", done: isDbConfigured },
    { label: "Carrito server-side con cookie", done: isDbConfigured },
    { label: "Checkout con Stripe Checkout + reservas de stock", done: isDbConfigured && isStripeConfigured },
    { label: "Webhook seguro (idempotente) que confirma pago y descuenta stock", done: isStripeConfigured },
  ];

  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Scaffold listo</h1>
        <p className="max-w-2xl text-neutral-600">
          Base de e-commerce de indumentaria para Australia: Next.js + Supabase/Postgres + Stripe
          Checkout (Card, Apple Pay, Google Pay, Afterpay, Zip). Precios en AUD con GST incluido.
        </p>
        <div className="flex gap-3 pt-2">
          <Link
            href="/shop"
            className="rounded bg-neutral-900 px-4 py-2 text-sm text-white hover:bg-neutral-700"
          >
            Ver catálogo
          </Link>
          <Link
            href="/admin"
            className="rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100"
          >
            Admin
          </Link>
        </div>
      </section>

      <section className="rounded border border-neutral-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-neutral-500">
          Estado del scaffold
        </h2>
        <ul className="space-y-2 text-sm">
          {steps.map((step) => (
            <li key={step.label} className="flex items-start gap-3">
              <span
                className={`mt-0.5 inline-block h-4 w-4 shrink-0 rounded-full text-center text-[10px] leading-4 ${
                  step.done ? "bg-green-600 text-white" : "bg-neutral-300 text-white"
                }`}
                aria-hidden
              >
                {step.done ? "✓" : "–"}
              </span>
              <span className={step.done ? "" : "text-neutral-500"}>{step.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded border border-neutral-200 bg-white p-5 text-sm text-neutral-600">
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-neutral-500">
          Próximos pasos
        </h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Configurar <code>.env.local</code> y aplicar <code>supabase/migrations/0001_init.sql</code>.
          </li>
          <li>Seed de catálogo de prueba (<code>scripts/seed.ts</code> — pendiente).</li>
          <li>Admin: pedidos, fulfillments y matriz de variantes.</li>
          <li>Integración de couriers (Australia Post / Sendle o Starshipit).</li>
        </ol>
      </section>
    </div>
  );
}
