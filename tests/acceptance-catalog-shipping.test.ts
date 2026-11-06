import { describe, expect, it } from "vitest";

import { adminCatalogMessages } from "../src/lib/i18n/messages/admin-catalog";
import { adminShippingMessages } from "../src/lib/i18n/messages/admin-shipping";
import { CatalogError } from "../src/lib/admin-catalog";
import { validateImageFileCode } from "../src/lib/product-images";
import { MoneyInputError, parseAudToCents } from "../src/lib/money-input";

describe("Admin Catalog & Shipping Acceptance Scenarios", () => {
  describe("1. Error translation for invalid stock adjustment", () => {
    it("translates negative stock error in Spanish", () => {
      const err = new CatalogError(
        "El ajuste de stock no es válido: el stock resultante sería negativo o menor a lo reservado",
        "STOCK_ADJUSTMENT_INVALID",
      );
      const translated = err.code
        ? adminCatalogMessages.es.actions[err.code]
        : err.message;
      expect(translated).toBe(
        "El ajuste de stock no es válido: el stock resultante sería negativo o menor a lo reservado",
      );
    });

    it("translates negative stock error in English", () => {
      const err = new CatalogError(
        "El ajuste de stock no es válido: el stock resultante sería negativo o menor a lo reservado",
        "STOCK_ADJUSTMENT_INVALID",
      );
      const translated = err.code
        ? adminCatalogMessages.en.actions[err.code]
        : err.message;
      expect(translated).toBe(
        "Stock adjustment is invalid: resulting stock would be negative or less than reserved",
      );
    });
  });

  describe("2. Error translation for invalid product image file", () => {
    it("translates unsupported image type error in Spanish and English", () => {
      const code = validateImageFileCode({ type: "image/gif", size: 1024 });
      expect(code).toBe("UNSUPPORTED_TYPE");

      expect(adminCatalogMessages.es.actions.imageUnsupportedType).toBe(
        "Formato no compatible. Solo se permiten imágenes JPEG, PNG o WebP.",
      );
      expect(adminCatalogMessages.en.actions.imageUnsupportedType).toBe(
        "Unsupported format. Only JPEG, PNG, or WebP images are allowed.",
      );
    });

    it("translates image size exceeded error in Spanish and English", () => {
      const code = validateImageFileCode({
        type: "image/jpeg",
        size: 6 * 1024 * 1024,
      });
      expect(code).toBe("SIZE_EXCEEDED");

      expect(adminCatalogMessages.es.actions.imageSizeExceeded).toBe(
        "La imagen supera el tamaño máximo permitido de 5 MB.",
      );
      expect(adminCatalogMessages.en.actions.imageSizeExceeded).toBe(
        "Image exceeds the maximum allowed size of 5 MB.",
      );
    });

    it("translates empty file error in Spanish and English", () => {
      const code = validateImageFileCode({ type: "image/png", size: 0 });
      expect(code).toBe("EMPTY_FILE");

      expect(adminCatalogMessages.es.actions.imageEmpty).toBe(
        "El archivo de imagen no puede estar vacío.",
      );
      expect(adminCatalogMessages.en.actions.imageEmpty).toBe(
        "Image file cannot be empty.",
      );
    });
  });

  describe("3. Error translation for invalid shipping zone amount", () => {
    it("translates invalid amount error in Spanish and English", () => {
      let code: string | undefined;
      try {
        parseAudToCents("invalid-amount");
      } catch (err) {
        if (err instanceof MoneyInputError) {
          code = err.code;
        }
      }
      expect(code).toBe("INVALID_FORMAT");

      expect(adminShippingMessages.es.actions.moneyInvalidFormat).toBe(
        "Monto inválido: debe ser un número no negativo con hasta 2 decimales",
      );
      expect(adminShippingMessages.en.actions.moneyInvalidFormat).toBe(
        "Invalid amount: must be a non-negative number with up to 2 decimal places",
      );
    });

    it("translates negative amount error in Spanish and English", () => {
      let code: string | undefined;
      try {
        parseAudToCents("-10.50");
      } catch (err) {
        if (err instanceof MoneyInputError) {
          code = err.code;
        }
      }
      expect(code).toBe("INVALID_FORMAT");
      expect(adminShippingMessages.es.actions.moneyInvalidFormat).toBeDefined();
      expect(adminShippingMessages.en.actions.moneyInvalidFormat).toBeDefined();
    });
  });

  describe("4. Breadcrumbs, badges and table headers in en and es", () => {
    it("has complete translations for all admin catalog entities", () => {
      expect(adminCatalogMessages.en.productsList.title).toBe("Product Catalog");
      expect(adminCatalogMessages.es.productsList.title).toBe("Catálogo de Productos");

      expect(adminCatalogMessages.en.statusBadge.active).toBe("Active");
      expect(adminCatalogMessages.es.statusBadge.active).toBe("Activo");
      expect(adminCatalogMessages.en.statusBadge.draft).toBe("Draft");
      expect(adminCatalogMessages.es.statusBadge.draft).toBe("Borrador");
      expect(adminCatalogMessages.en.statusBadge.archived).toBe("Archived");
      expect(adminCatalogMessages.es.statusBadge.archived).toBe("Archivado");

      expect(adminCatalogMessages.en.productDetail.variantsSection.title).toBe(
        "Variants & inventory",
      );
      expect(adminCatalogMessages.es.productDetail.variantsSection.title).toBe(
        "Variantes e inventario",
      );
    });

    it("has complete translations for all admin shipping entities", () => {
      expect(adminShippingMessages.en.list.title).toBe("Shipping Zones");
      expect(adminShippingMessages.es.list.title).toBe("Zonas de envío");

      expect(adminShippingMessages.en.list.table.standard).toBe("Standard");
      expect(adminShippingMessages.es.list.table.standard).toBe("Estándar");

      expect(adminShippingMessages.en.list.table.restOfWorldBadge).toBe(
        "Rest of world",
      );
      expect(adminShippingMessages.es.list.table.restOfWorldBadge).toBe(
        "Resto del mundo",
      );
    });
  });
});
