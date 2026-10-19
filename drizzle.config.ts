import { defineConfig } from "drizzle-kit";

// drizzle-kit se usa para introspección y generación de tipos.
// La fuente de verdad del esquema son las migraciones SQL de supabase/.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  casing: "snake_case",
});
