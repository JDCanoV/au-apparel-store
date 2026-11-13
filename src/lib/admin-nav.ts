/**
 * Determina si una ruta del admin debe considerarse activa en base al pathname actual.
 * - "/admin" solo está activa si el pathname es exactamente "/admin" (o "/admin/").
 * - Otras rutas ("prefix") están activas si coinciden exactamente o empiezan con "prefix/".
 *   Ejemplo: "/admin/products/123" activa "/admin/products".
 */
export function isAdminRouteActive(pathname: string, href: string): boolean {
  const normalizedPath =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  const normalizedHref =
    href.length > 1 && href.endsWith("/") ? href.slice(0, -1) : href;

  if (normalizedHref === "/admin") {
    return normalizedPath === "/admin";
  }

  return (
    normalizedPath === normalizedHref ||
    normalizedPath.startsWith(`${normalizedHref}/`)
  );
}
