import { cookies } from "next/headers";

import { DEFAULT_LOCALE, LOCALE_COOKIE, localeSchema, type Locale } from "./config";
export { format } from "./format";

/**
 * Obtiene el locale actual del visitante leyendo la cookie `lang`.
 * Si no está configurada o el valor es inválido, retorna el `DEFAULT_LOCALE` ("en").
 */
export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const parsed = localeSchema.safeParse(rawLocale);
  return parsed.success ? parsed.data : DEFAULT_LOCALE;
}
