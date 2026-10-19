import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { requireEnv } from "@/lib/env";
import * as schema from "./schema";

type Sql = ReturnType<typeof postgres>;

let client: Sql | undefined;

/**
 * Cliente de base de datos con patrón lazy: no se instancia hasta que una
 * request lo usa, así el build no falla si falta DATABASE_URL.
 *
 * IMPORTANTE: usar la URL del POOLER de Supabase (Supavisor, transaction
 * mode, puerto 6543). `prepare: false` es obligatorio en ese modo.
 */
export function getDb() {
  if (!client) {
    client = postgres(requireEnv("DATABASE_URL"), {
      prepare: false,
      max: 1, // serverless: 1 conexión por instancia
      idle_timeout: 20,
    });
  }
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof getDb>;
export { schema };
