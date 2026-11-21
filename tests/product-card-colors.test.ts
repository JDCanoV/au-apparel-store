import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ProductCard } from "../src/components/ProductCard";
import { shopMessages } from "../src/lib/i18n/messages/shop";
import type { ProductCardData } from "../src/lib/product-card";

describe("ProductCard color swatches dots", () => {
  const baseProduct: ProductCardData = {
    id: "prod-1",
    slug: "vestido-prueba",
    title: "Vestido Prueba",
    variants: [
      {
        priceCents: 4995,
        compareAtCents: null,
        stockAvailable: 10,
        trackInventory: true,
        allowBackorder: false,
      },
    ],
  };

  it("renders without color dots if product has no colors", async () => {
    const card = await ProductCard({
      product: { ...baseProduct, colors: [] },
      rates: null,
      t: shopMessages.en,
    });
    const html = renderToStaticMarkup(card);

    expect(html).not.toContain("Available in");
    expect(html).not.toContain("Disponible en");
  });

  it("renders 3 color dots with decorative aria-label in English and Spanish", async () => {
    const productWith3Colors: ProductCardData = {
      ...baseProduct,
      colors: [
        { id: "c1", name: "Blanco", hex: "#FFFFFF" },
        { id: "c2", name: "Negro", hex: "#000000" },
        { id: "c3", name: "Arena", hex: "#D2B48C" },
      ],
    };

    // English
    const cardEn = await ProductCard({
      product: productWith3Colors,
      rates: null,
      t: shopMessages.en,
    });
    const htmlEn = renderToStaticMarkup(cardEn);
    expect(htmlEn).toContain('aria-label="Available in 3 colors"');
    expect(htmlEn).toContain("background-color:#FFFFFF");
    expect(htmlEn).toContain("background-color:#000000");
    expect(htmlEn).toContain("background-color:#D2B48C");

    // Spanish
    const cardEs = await ProductCard({
      product: productWith3Colors,
      rates: null,
      t: shopMessages.es,
    });
    const htmlEs = renderToStaticMarkup(cardEs);
    expect(htmlEs).toContain('aria-label="Disponible en 3 colores"');
  });

  it("renders max 4 dots and +N counter when more than 4 colors exist", async () => {
    const productWith6Colors: ProductCardData = {
      ...baseProduct,
      colors: [
        { id: "c1", name: "C1", hex: "#111111" },
        { id: "c2", name: "C2", hex: "#222222" },
        { id: "c3", name: "C3", hex: "#333333" },
        { id: "c4", name: "C4", hex: "#444444" },
        { id: "c5", name: "C5", hex: "#555555" },
        { id: "c6", name: "C6", hex: "#666666" },
      ],
    };

    const card = await ProductCard({
      product: productWith6Colors,
      rates: null,
      t: shopMessages.es,
    });
    const html = renderToStaticMarkup(card);

    expect(html).toContain('aria-label="Disponible en 6 colores"');
    expect(html).toContain("+2");
    expect(html).toContain("background-color:#444444");
    expect(html).not.toContain("background-color:#555555");
  });
});
