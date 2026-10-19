import { z } from "zod";

/**
 * Validación de configuración (todas opcionales a propósito: el proyecto
 * debe compilar y arrancar sin secretos, y fallar con mensaje claro recién
 * cuando una feature los necesita).
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  STRIPE_SECRET_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_SITE_URL: z.string().min(1).default("http://localhost:3000"),

  // Envío ecommerce AU (centavos AUD, GST incluido)
  NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS: z.coerce.number().int().nonnegative().default(15000),
  NEXT_PUBLIC_STANDARD_SHIPPING_CENTS: z.coerce.number().int().nonnegative().default(995),
  NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS: z.coerce.number().int().nonnegative().default(1495),
});

export const env = schema.parse(process.env);

export const isDbConfigured = Boolean(env.DATABASE_URL);
export const isStripeConfigured = Boolean(env.STRIPE_SECRET_KEY);

export function requireEnv(key: keyof typeof env): string {
  const value = env[key];
  if (value === undefined || value === null || value === "") {
    throw new Error(
      `Variable de entorno requerida no configurada: ${String(key)}. Copiar .env.example a .env.local y completarla.`,
    );
  }
  return String(value);
}

export const shippingConfig = {
  freeThresholdCents: env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS,
  standardCents: env.NEXT_PUBLIC_STANDARD_SHIPPING_CENTS,
  expressCents: env.NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS,
} as const;
