import { describe, expect, it } from "vitest";

import { resolveShippingZone, shippingConfigFromZone } from "../src/lib/shipping";

describe("shippingConfigFromZone", () => {
  it("zona con todo definido (standard, express y free threshold)", () => {
    const zone = {
      standard_cents: 995,
      express_cents: 1495,
      free_threshold_cents: 15000,
    };
    const result = shippingConfigFromZone(zone);

    expect(result.expressAvailable).toBe(true);
    expect(result.config).toEqual({
      standardCents: 995,
      expressCents: 1495,
      freeThresholdCents: 15000,
    });
  });

  it("zona con free_threshold_cents null (sin envio gratis)", () => {
    const zone = {
      standard_cents: 1200,
      express_cents: 2000,
      free_threshold_cents: null,
    };
    const result = shippingConfigFromZone(zone);

    expect(result.expressAvailable).toBe(true);
    expect(result.config.freeThresholdCents).toBe(Number.MAX_SAFE_INTEGER);
    expect(result.config.standardCents).toBe(1200);
    expect(result.config.expressCents).toBe(2000);
  });

  it("zona con express_cents null (express no disponible)", () => {
    const zone = {
      standard_cents: 3500,
      express_cents: null,
      free_threshold_cents: null,
    };
    const result = shippingConfigFromZone(zone);

    expect(result.expressAvailable).toBe(false);
    expect(result.config.expressCents).toBe(3500); // valor de relleno igual a standard
    expect(result.config.standardCents).toBe(3500);
    expect(result.config.freeThresholdCents).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("resolveShippingZone", () => {
  const zones = [
    {
      id: "zone-au",
      name: "Australia",
      countries: ["AU"],
      is_rest_of_world: false,
      standard_cents: 995,
      express_cents: 1495,
      free_threshold_cents: 15000,
      is_active: true,
      position: 0,
      created_at: new Date(),
      updated_at: new Date(),
    },
    {
      id: "zone-row",
      name: "Resto del mundo",
      countries: [],
      is_rest_of_world: true,
      standard_cents: 3500,
      express_cents: null,
      free_threshold_cents: null,
      is_active: true,
      position: 1,
      created_at: new Date(),
      updated_at: new Date(),
    },
    {
      id: "zone-inactive",
      name: "Inactiva",
      countries: ["NZ"],
      is_rest_of_world: false,
      standard_cents: 1000,
      express_cents: null,
      free_threshold_cents: null,
      is_active: false,
      position: 2,
      created_at: new Date(),
      updated_at: new Date(),
    },
  ];

  it("encuentra la zona activa que contiene el pais (case insensitive)", () => {
    const zoneAu = resolveShippingZone(zones, "AU");
    expect(zoneAu?.id).toBe("zone-au");

    const zoneAuLower = resolveShippingZone(zones, "au");
    expect(zoneAuLower?.id).toBe("zone-au");
  });

  it("ignora zonas inactivas y cae en resto del mundo", () => {
    const zoneNz = resolveShippingZone(zones, "NZ");
    expect(zoneNz?.id).toBe("zone-row");
  });

  it("devuelve resto del mundo si el pais no tiene zona especifica", () => {
    const zoneUs = resolveShippingZone(zones, "US");
    expect(zoneUs?.id).toBe("zone-row");
  });

  it("devuelve null si no hay coincidencia ni zona resto del mundo", () => {
    const activeWithoutRow = zones.filter((z) => !z.is_rest_of_world && z.is_active);
    const zoneUs = resolveShippingZone(activeWithoutRow, "US");
    expect(zoneUs).toBeNull();
  });
});
