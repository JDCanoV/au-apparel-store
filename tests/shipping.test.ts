import { describe, expect, it } from "vitest";

import { legalMessages } from "../src/lib/i18n/messages/legal";
import {
  filterShippingLegalSections,
  resolveShippingZone,
  shippingConfigFromZone,
} from "../src/lib/shipping";

describe("shippingConfigFromZone", () => {
  it("zona con standard y express definidos", () => {
    const zone = {
      standard_cents: 995,
      express_cents: 1495,
    };
    const result = shippingConfigFromZone(zone);

    expect(result.expressAvailable).toBe(true);
    expect(result.config).toEqual({
      standardCents: 995,
      expressCents: 1495,
    });
  });

  it("zona con express_cents null (express no disponible)", () => {
    const zone = {
      standard_cents: 3500,
      express_cents: null,
    };
    const result = shippingConfigFromZone(zone);

    expect(result.expressAvailable).toBe(false);
    expect(result.config.expressCents).toBe(3500); // valor de relleno igual a standard
    expect(result.config.standardCents).toBe(3500);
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

describe("filterShippingLegalSections", () => {
  it("keeps the Express bullet when express is available", () => {
    const filtered = filterShippingLegalSections(legalMessages.en.shipping.sections, true);
    const costSection = filtered.find((s) => s.heading === "Shipping cost");
    expect(costSection?.bullets?.some((b) => b.includes("{expressPrice}"))).toBe(true);
  });

  it("omits the Express bullet when express is unavailable without mutating source", () => {
    const filtered = filterShippingLegalSections(legalMessages.en.shipping.sections, false);
    const costSection = filtered.find((s) => s.heading === "Shipping cost");
    expect(costSection?.bullets?.some((b) => b.includes("{expressPrice}"))).toBe(false);
    expect(costSection?.bullets).toHaveLength(3);

    const originalCost = legalMessages.en.shipping.sections.find(
      (s) => s.heading === "Shipping cost",
    );
    expect(originalCost?.bullets).toHaveLength(4);
  });
});
