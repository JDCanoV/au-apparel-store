"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { ProductGallery, type ProductImageItem } from "@/components/product/ProductGallery";
import { ProductPurchase, type VariantData } from "@/components/product/ProductPurchase";
import type { FxRates } from "@/lib/fx";
import type { ProductMessages } from "@/lib/i18n/messages/product";
import type { ProductColorDataResult, ProductColorItem } from "@/lib/product-colors";

function isColorSoldOut(c: ProductColorItem): boolean {
  return (
    c.variants.length > 0 &&
    c.variants.every(
      (v) =>
        v.trackInventory &&
        !v.allowBackorder &&
        (v.stockAvailable ?? 0) <= 0,
    )
  );
}

export interface ProductColorViewProps {
  productTitle: string;
  images: ProductImageItem[];
  variants: VariantData[];
  colorData: ProductColorDataResult;
  rates: FxRates | null;
  t: ProductMessages;
  initialColorId?: string;
  header: React.ReactNode;
  children?: React.ReactNode;
}

export function ProductColorView({
  productTitle,
  images,
  variants,
  colorData,
  rates,
  t,
  initialColorId,
  header,
  children,
}: ProductColorViewProps) {
  const hasColors = colorData.colors.length > 0;

  // Determine initial color:
  // 1. initialColorId from url if valid and exists in colorData.colors
  // 2. First color with stock
  // 3. First color
  const defaultColorId = useMemo(() => {
    if (!hasColors) return "";
    if (initialColorId && colorData.colors.some((c) => c.id === initialColorId)) {
      return initialColorId;
    }
    const firstWithStock = colorData.colors.find((c) => !isColorSoldOut(c));
    return (firstWithStock ?? colorData.colors[0]).id;
  }, [hasColors, colorData.colors, initialColorId]);

  const [selectedColorId, setSelectedColorId] = useState<string>(defaultColorId);

  // Sync client-side URL param on mount if present
  useEffect(() => {
    if (!hasColors) return;
    try {
      const search = window.location.search;
      if (!search) return;
      const params = new URLSearchParams(search);
      const colorParam = params.get("color");
      if (colorParam) {
        const parsed = z.string().uuid().safeParse(colorParam);
        if (parsed.success && colorData.colors.some((c) => c.id === parsed.data)) {
          setSelectedColorId(parsed.data);
        }
      }
    } catch {
      // ignore
    }
  }, [hasColors, colorData.colors]);

  const handleSelectColor = useCallback((colorId: string) => {
    setSelectedColorId(colorId);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("color", colorId);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // ignore
      }
    }
  }, []);

  // Compute displayed images for ProductGallery
  // "Al elegir un color: el carrusel muestra SOLO las fotos de ese color
  // (si un color no tuviera fotos, muestra las fotos sin color o todas, nunca vacio)"
  const displayedImages = useMemo(() => {
    if (!hasColors) return images;

    const selectedColor =
      colorData.colors.find((c) => c.id === selectedColorId) ??
      colorData.colors[0];

    if (!selectedColor) return images;

    const colorImages = images.filter((img) =>
      selectedColor.imageIds.includes(img.id),
    );
    if (colorImages.length > 0) {
      return colorImages;
    }

    const unassignedImages = images.filter((img) =>
      colorData.imagesWithoutColor.includes(img.id),
    );
    if (unassignedImages.length > 0) {
      return unassignedImages;
    }

    return images;
  }, [hasColors, images, colorData, selectedColorId]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-14 items-start">
      {/* Izquierda: galería */}
      <div className="w-full">
        <ProductGallery
          images={displayedImages}
          productTitle={productTitle}
          t={t.gallery}
        />
      </div>

      {/* Derecha (sticky top): información del producto y compra */}
      <div className="w-full space-y-6 md:sticky md:top-24">
        {header}

        <ProductPurchase
          variants={variants}
          rates={rates}
          t={t.purchase}
          colors={hasColors ? colorData.colors : undefined}
          selectedColorId={selectedColorId}
          onSelectColor={handleSelectColor}
        />

        {children}
      </div>
    </div>
  );
}
