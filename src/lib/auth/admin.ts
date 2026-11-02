import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { createSupabaseServerClient } from "../supabase/server";

/**
 * Función pura que valida si un usuario tiene rol de admin.
 * Verifica estrictamente app_metadata.role === 'admin' (nunca user_metadata).
 */
export function isAdminUser(
  user?: { app_metadata?: Record<string, unknown> | null; user_metadata?: Record<string, unknown> | null } | null,
): boolean {
  return user?.app_metadata?.role === "admin";
}

/**
 * Obtiene el usuario autenticado actual desde el servidor y verifica
 * si es administrador. Usa supabase.auth.getUser() (NO getSession).
 */
export async function getAdminUser(): Promise<User | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  if (!isAdminUser(user)) {
    return null;
  }

  return user;
}

/**
 * Requiere que el usuario actual sea administrador.
 * Si no lo es, redirige inmediatamente a /admin/login.
 * Devuelve el objeto User verificado.
 */
export async function requireAdmin(): Promise<User> {
  const user = await getAdminUser();
  if (!user) {
    redirect("/admin/login");
  }
  return user;
}
