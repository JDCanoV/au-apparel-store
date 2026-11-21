import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ProductGallery, type ProductImageItem } from "../src/components/product/ProductGallery";
import { productMessages } from "../src/lib/i18n/messages/product";

const makeImages = (count: number): ProductImageItem[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `img-${i + 1}`,
    storagePath: `product-1/img-${i + 1}.png`,
    altText: `Image ${i + 1}`,
    position: i,
  }));

describe("ProductGallery rendering & accessibility", () => {
  it("renders 3:4 placeholder when images list is empty", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductGallery, {
        images: [],
        productTitle: "Linen Shirt",
        t: productMessages.en.gallery,
      }),
    );

    expect(html).toContain("L");
    expect(html).toContain(productMessages.en.gallery.noImage);
    expect(html).not.toContain('role="region"');
  });

  it("renders single image without arrows, thumbnails, counter, or dots", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductGallery, {
        images: makeImages(1),
        productTitle: "Silk Scarf",
        t: productMessages.en.gallery,
      }),
    );

    // Region container exists
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('aria-label="Silk Scarf"');

    // No thumbnails, arrows, counter, or dots
    expect(html).not.toContain(productMessages.en.gallery.previousImage);
    expect(html).not.toContain(productMessages.en.gallery.nextImage);
    expect(html).not.toContain("1 / 1");
    expect(html).not.toContain('role="tab"');
    expect(html).not.toContain('role="tablist"');
  });

  it("renders 3 images with arrows, thumbnails, counter, and dots", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductGallery, {
        images: makeImages(3),
        productTitle: "Wool Coat",
        t: productMessages.en.gallery,
      }),
    );

    // Container
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('aria-label="Wool Coat"');

    // Navigation arrows
    expect(html).toContain(productMessages.en.gallery.previousImage);
    expect(html).toContain(productMessages.en.gallery.nextImage);

    // Counter with aria-live="polite"
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("1 / 3");

    // Thumbnails: aria-current on active thumbnail, NO role="tab"
    expect(html).toContain('aria-current="true"');
    expect(html).not.toContain('role="tab"');
    expect(html).not.toContain('role="tablist"');

    // Dots should be present for 3 images (<= 8)
    const dotMatches = html.match(/View image \d of 3/g);
    // 3 thumbnails in desktop + 3 dots in mobile = 6 aria-label matches
    expect(dotMatches?.length).toBe(6);
  });

  it("renders 10 images with counter but WITHOUT mobile dots (> 8 photos)", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductGallery, {
        images: makeImages(10),
        productTitle: "Denim Jeans",
        t: productMessages.en.gallery,
      }),
    );

    // Counter with aria-live="polite"
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("1 / 10");

    // No dots when images > 8: only the 10 desktop thumbnail buttons should match
    const matches = html.match(/View image \d+ of 10/g);
    expect(matches?.length).toBe(10);
  });

  it("supports Spanish translations", () => {
    const html = renderToStaticMarkup(
      React.createElement(ProductGallery, {
        images: makeImages(3),
        productTitle: "Camisa de Lino",
        t: productMessages.es.gallery,
      }),
    );

    expect(html).toContain('aria-roledescription="carrusel"');
    expect(html).toContain(productMessages.es.gallery.previousImage);
    expect(html).toContain(productMessages.es.gallery.nextImage);
  });
});
