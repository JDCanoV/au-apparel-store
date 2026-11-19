import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { requireEnv } from "@/lib/env";

let admin: SupabaseClient | undefined;

/**
 * Cliente Supabase con service_role. SOLO en el servidor: bypassa RLS.
 * Nunca importar desde componentes cliente.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!admin) {
    admin = createClient(
      requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
      requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return admin;
}
