import type { LegalSection } from "@/lib/i18n/messages/legal";
import type { ShippingConfig } from "@/lib/money";

export interface ZonePricing {
  standard_cents: number;
  express_cents?: number | null;
}

export interface ShippingConfigResult {
  config: ShippingConfig;
  expressAvailable: boolean;
}

/**
 * Construye el ShippingConfig para calcOrderTotals a partir de una zona de envio.
 * - express_cents null -> express no disponible (expressAvailable = false, expressCents = standard_cents).
 */
export function shippingConfigFromZone(zone: ZonePricing): ShippingConfigResult {
  const expressAvailable = zone.express_cents !== null && zone.express_cents !== undefined;
  const expressCents = expressAvailable ? (zone.express_cents as number) : zone.standard_cents;

  return {
    config: {
      standardCents: zone.standard_cents,
      expressCents,
    },
    expressAvailable,
  };
}

export interface ZoneMatcher {
  id: string;
  name: string;
  countries: string[];
  is_rest_of_world: boolean;
  is_active: boolean;
  standard_cents: number;
  express_cents?: number | null;
}

/**
 * Resuelve la zona de envio para un pais:
 * 1. Zona activa cuyo array de countries contiene el codigo del pais.
 * 2. Si no hay, zona activa resto del mundo (is_rest_of_world = true).
 */
export function resolveShippingZone<T extends ZoneMatcher>(
  zones: T[],
  countryCode: string,
): T | null {
  const normalizedCountry = countryCode.trim().toUpperCase();

  const specificZone = zones.find(
    (zone) =>
      zone.is_active &&
      zone.countries.some((c) => c.trim().toUpperCase() === normalizedCountry),
  );

  if (specificZone) {
    return specificZone;
  }

  const restOfWorldZone = zones.find(
    (zone) => zone.is_active && zone.is_rest_of_world,
  );

  return restOfWorldZone ?? null;
}

/**
 * Filters out the Express cost bullet from shipping legal sections when Express is unavailable.
 */
export function filterShippingLegalSections(
  sections: LegalSection[],
  expressAvailable: boolean,
): LegalSection[] {
  if (expressAvailable) return sections;
  return sections.map((section) =>
    section.bullets
      ? {
          ...section,
          bullets: section.bullets.filter((b) => !b.includes("{expressPrice}")),
        }
      : section,
  );
}
