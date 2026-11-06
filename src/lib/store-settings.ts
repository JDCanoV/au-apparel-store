import { cache } from "react";

import { getDb } from "@/lib/db";
import { storeSettings } from "@/lib/db/schema";
import { isDbConfigured } from "@/lib/env";

/**
 * Consulta la configuración de la tienda desde la tabla `store_settings`.
 * Envuelto con `react.cache` para garantizar una sola query por ciclo de render.
 */
export const getStoreSettings = cache(async () => {
  if (!isDbConfigured) return null;
  try {
    const db = getDb();
    const [settings] = await db.select().from(storeSettings).limit(1);
    return settings ?? null;
  } catch (error) {
    console.error("Error al obtener store_settings:", error);
    return null;
  }
});
