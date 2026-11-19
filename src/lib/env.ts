import "server-only";

import { z } from "zod";

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

/**
 * Validación de configuración (todas opcionales a propósito: el proyecto
 * debe compilar y arrancar sin secretos, y fallar con mensaje claro recién
 * cuando una feature los necesita).
 */
export const envSchema = z.object({
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  STRIPE_SECRET_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  STRIPE_WEBHOOK_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  NEXT_PUBLIC_SITE_URL: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default("http://localhost:3000"),
  ),

  // Envío ecommerce AU (centavos AUD, GST incluido)
  NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().nonnegative().default(15000),
  ),
  NEXT_PUBLIC_STANDARD_SHIPPING_CENTS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().nonnegative().default(995),
  ),
  NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().nonnegative().default(1495),
  ),
});

export const env = envSchema.parse(process.env);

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
