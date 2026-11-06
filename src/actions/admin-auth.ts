"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { isAdminUser } from "@/lib/auth/admin";
import { adminOrdersMessages } from "@/lib/i18n/messages/admin-orders";
import { getLocale } from "@/lib/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminAuthActionState = {
  error?: string | null;
};

/**
 * Server action para iniciar sesión en el panel de administración.
 * Valida email + password con Zod, autentica contra Supabase y
 * verifica que el usuario tenga rol de administrador en app_metadata.
 */
export async function login(
  _prevState: AdminAuthActionState,
  formData: FormData,
): Promise<AdminAuthActionState> {
  const locale = await getLocale();
  const t = adminOrdersMessages[locale].login;

  const loginSchema = z.object({
    email: z.string().trim().email(t.errors.invalidEmail),
    password: z.string().min(1, t.errors.passwordRequired),
  });

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? t.errors.invalidData,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: t.errors.invalidCredentials };
  }

  if (!isAdminUser(data.user)) {
    await supabase.auth.signOut();
    return { error: t.errors.unauthorized };
  }

  redirect("/admin");
}

export const loginAction = login;

/**
 * Server action para cerrar la sesión de administración.
 */
export async function logout(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
