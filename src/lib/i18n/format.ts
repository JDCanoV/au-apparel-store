/**
 * Reemplaza placeholders `{name}` en un template con los valores correspondientes.
 * Si un placeholder no está presente en `vars`, se conserva intacto en la salida.
 */
export function format(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    const value = vars[key];
    return value !== undefined ? String(value) : match;
  });
}
