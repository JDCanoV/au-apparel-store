import { describe, expect, it } from "vitest";

import { envSchema } from "../src/lib/env";

describe("envSchema", () => {
  it("trata string vacío como undefined en variables opcionales", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    });

    expect(parsed.DATABASE_URL).toBeUndefined();
    expect(parsed.STRIPE_SECRET_KEY).toBeUndefined();
    expect(parsed.STRIPE_WEBHOOK_SECRET).toBeUndefined();
    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
    expect(parsed.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
  });

  it("trata string con solo espacios como undefined en variables opcionales", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "   ",
      STRIPE_SECRET_KEY: "  \t  ",
      STRIPE_WEBHOOK_SECRET: " \n ",
    });

    expect(parsed.DATABASE_URL).toBeUndefined();
    expect(parsed.STRIPE_SECRET_KEY).toBeUndefined();
    expect(parsed.STRIPE_WEBHOOK_SECRET).toBeUndefined();
  });

  it("conserva valores reales en variables opcionales", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "postgresql://postgres:password@localhost:5432/test",
      STRIPE_SECRET_KEY: "sk_test_12345",
      STRIPE_WEBHOOK_SECRET: "whsec_test_67890",
      NEXT_PUBLIC_SITE_URL: "https://example.com",
    });

    expect(parsed.DATABASE_URL).toBe("postgresql://postgres:password@localhost:5432/test");
    expect(parsed.STRIPE_SECRET_KEY).toBe("sk_test_12345");
    expect(parsed.STRIPE_WEBHOOK_SECRET).toBe("whsec_test_67890");
    expect(parsed.NEXT_PUBLIC_SITE_URL).toBe("https://example.com");
  });

  it("usa valores por defecto cuando las variables numéricas vienen vacías o con espacios", () => {
    const parsedEmpty = envSchema.parse({
      NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS: "",
      NEXT_PUBLIC_STANDARD_SHIPPING_CENTS: "",
      NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS: "",
    });

    expect(parsedEmpty.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS).toBe(15000);
    expect(parsedEmpty.NEXT_PUBLIC_STANDARD_SHIPPING_CENTS).toBe(995);
    expect(parsedEmpty.NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS).toBe(1495);

    const parsedSpaces = envSchema.parse({
      NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS: "   ",
      NEXT_PUBLIC_STANDARD_SHIPPING_CENTS: "  ",
      NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS: "    ",
    });

    expect(parsedSpaces.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS).toBe(15000);
    expect(parsedSpaces.NEXT_PUBLIC_STANDARD_SHIPPING_CENTS).toBe(995);
    expect(parsedSpaces.NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS).toBe(1495);
  });

  it("conserva valores numéricos explícitos", () => {
    const parsed = envSchema.parse({
      NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS: "20000",
      NEXT_PUBLIC_STANDARD_SHIPPING_CENTS: "1200",
      NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS: "2500",
    });

    expect(parsed.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS).toBe(20000);
    expect(parsed.NEXT_PUBLIC_STANDARD_SHIPPING_CENTS).toBe(1200);
    expect(parsed.NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS).toBe(2500);
  });

  it("usa el valor por defecto para NEXT_PUBLIC_SITE_URL cuando viene vacío", () => {
    const parsed = envSchema.parse({
      NEXT_PUBLIC_SITE_URL: "",
    });

    expect(parsed.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("evalúa isDbConfigured e isStripeConfigured como false con valores vacíos", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "",
      STRIPE_SECRET_KEY: "   ",
    });

    expect(Boolean(parsed.DATABASE_URL)).toBe(false);
    expect(Boolean(parsed.STRIPE_SECRET_KEY)).toBe(false);
  });

  it("permite parsear un objeto correspondiente a un .env.example vacío sin lanzar error", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS: "15000",
      NEXT_PUBLIC_STANDARD_SHIPPING_CENTS: "995",
      NEXT_PUBLIC_EXPRESS_SHIPPING_CENTS: "1495",
    });

    expect(parsed.DATABASE_URL).toBeUndefined();
    expect(parsed.STRIPE_SECRET_KEY).toBeUndefined();
    expect(parsed.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
    expect(parsed.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_CENTS).toBe(15000);
  });
});
