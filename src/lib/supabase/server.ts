import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { requireEnv } from "../env";

/**
 * Cliente Supabase para Server Components, Server Actions y Route Handlers.
 * Respeta RLS y utiliza NEXT_PUBLIC_SUPABASE_ANON_KEY (nunca service_role).
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Llamado desde un Server Component donde las cookies no se pueden mutar.
            // El proxy/middleware se encarga de refrescar las sesiones.
          }
        },
      },
    },
  );
}
