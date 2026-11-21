import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

import { ProductPurchase } from "../src/components/product/ProductPurchase";
import { productMessages } from "../src/lib/i18n/messages/product";
import type { ProductColorItem } from "@/lib/product-colors";

describe("ProductPurchase with colors", () => {
  const sampleColors: ProductColorItem[] = [
    {
      id: "color-blanco",
      name: "Blanco",
      hex: "#FFFFFF",
      position: 0,
      priceCents: 5995,
      compareAtPriceCents: 6995,
      imageIds: ["img-white-1"],
      variants: [
        {
          id: "v-blanco-s",
          size: "S",
          stockAvailable: 5,
          trackInventory: true,
          allowBackorder: false,
        },
        {
          id: "v-blanco-m",
          size: "M",
          stockAvailable: 0,
          trackInventory: true,
          allowBackorder: false,
        },
      ],
    },
    {
      id: "color-arena",
      name: "Arena",
      hex: "#D2B48C",
      position: 1,
      priceCents: 4995,
      compareAtPriceCents: null,
      imageIds: ["img-sand-1"],
      variants: [
        {
          id: "v-arena-s",
          size: "S",
          stockAvailable: 0,
          trackInventory: true,
          allowBackorder: false,
        },
        {
          id: "v-arena-m",
          size: "M",
          stockAvailable: 0,
          trackInventory: true,
          allowBackorder: false,
        },
      ],
    },
    {
      id: "color-vino",
      name: "Vino",
      hex: "#722F37",
      position: 2,
      priceCents: 6995,
      compareAtPriceCents: null,
      imageIds: ["img-wine-1"],
      variants: [
        {
          id: "v-vino-s",
          size: "S",
          stockAvailable: 0,
          trackInventory: true,
          allowBackorder: false,
        },
        {
          id: "v-vino-m",
          size: "M",
          stockAvailable: 3,
          trackInventory: true,
          allowBackorder: false,
        },
      ],
    },
  ];

  it("renders color swatches radiogroup with proper accessibility", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductPurchase, {
        variants: [],
        rates: null,
        t: productMessages.es.purchase,
        colors: sampleColors,
        selectedColorId: "color-blanco",
      }),
    );

    // Radiogroup container
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Color"');

    // Selected color label
    expect(html).toContain("Color:");
    expect(html).toContain("Blanco");

    // Price of selected color ($59.95) and compareAt ($69.95)
    expect(html).toContain("$59.95");
    expect(html).toContain("$69.95");

    // Blanco radio button: checked, not sold out
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-label="Blanco"');

    // Arena radio button: sold out in all sizes -> aria-label includes Agotado, has diagonal line
    expect(html).toContain('aria-label="Arena - Agotado"');
    expect(html).toContain("<line");

    // Sizes header: Talla in Spanish
    expect(html).toContain("Talla");
  });

  it("renders sold out button when selected color has all sizes depleted", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductPurchase, {
        variants: [],
        rates: null,
        t: productMessages.es.purchase,
        colors: sampleColors,
        selectedColorId: "color-arena",
      }),
    );

    expect(html).toContain("Color:");
    expect(html).toContain("Arena");
    expect(html).toContain("$49.95");

    // Add to cart button is disabled with text 'Agotado'
    expect(html).toContain("disabled");
    expect(html).toContain("Agotado");
  });

  it("renders regular product without colors identically to standard variant selector", () => {
    const regularVariants = [
      {
        id: "v-1",
        title: "Standard",
        sku: "STD-1",
        priceCents: 3995,
        compareAtCents: null,
        position: 0,
        status: "active",
        trackInventory: true,
        allowBackorder: false,
        stockAvailable: 10,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(ProductPurchase, {
        variants: regularVariants,
        rates: null,
        t: productMessages.en.purchase,
      }),
    );

    // Shows Variant in English, not Color
    expect(html).toContain("Variant");
    expect(html).not.toContain("Color:");
    expect(html).toContain("$39.95");
    expect(html).toContain("Standard");
    expect(html).toContain("Add to cart");
  });

  it("selects first available size when entering with a color whose first size is depleted", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductPurchase, {
        variants: [],
        rates: null,
        t: productMessages.es.purchase,
        colors: sampleColors,
        selectedColorId: "color-vino",
      }),
    );

    expect(html).toContain("Color:");
    expect(html).toContain("Vino");
    expect(html).toContain("$69.95");

    // Size S is depleted: disabled, line-through
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*><span>S<\/span>/);

    // Size M is available and selected by default: aria-checked="true", not disabled
    expect(html).toMatch(/<button[^>]*aria-checked="true"[^>]*><span>M<\/span>/);

    // Add to cart button is enabled with 'Agregar al carrito', not 'Agotado'
    expect(html).toContain("Agregar al carrito");
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Agotado<\/button>/);
  });
});
