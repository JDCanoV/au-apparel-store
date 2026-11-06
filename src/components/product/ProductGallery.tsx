"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";

import { format } from "@/lib/i18n/format";
import type { ProductMessages } from "@/lib/i18n/messages/product";
import { publicImageUrl } from "@/lib/product-images";

export interface ProductImageItem {
  id: string;
  storagePath: string;
  altText: string | null;
  position: number;
}

export interface ProductGalleryProps {
  images: ProductImageItem[];
  productTitle: string;
  t: ProductMessages["gallery"];
}

export function ProductGallery({ images, productTitle, t }: ProductGalleryProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  // If there are no images, show the 3:4 placeholder with the first letter
  if (images.length === 0) {
    const initial = productTitle.trim().charAt(0).toUpperCase() || "A";
    return (
      <div
        className="relative aspect-[3/4] w-full overflow-hidden rounded-md border border-line bg-surface flex items-center justify-center select-none"
        aria-label={t.noImage}
      >
        <span className="font-logo text-8xl font-normal text-muted" aria-hidden="true">
          {initial}
        </span>
        <span className="sr-only">{t.noImage}</span>
      </div>
    );
  }

  // Handle mobile horizontal scroll to update the active indicator
  const handleScroll = useCallback(() => {
    const el = carouselRef.current;
    if (!el) return;
    const width = el.clientWidth;
    if (width > 0) {
      const newIndex = Math.round(el.scrollLeft / width);
      if (newIndex >= 0 && newIndex < images.length && newIndex !== selectedIndex) {
        setSelectedIndex(newIndex);
      }
    }
  }, [images.length, selectedIndex]);

  const scrollTo = (index: number) => {
    setSelectedIndex(index);
    const el = carouselRef.current;
    if (el) {
      el.scrollTo({
        left: index * el.clientWidth,
        behavior: "smooth",
      });
    }
  };

  const currentImage = images[selectedIndex] ?? images[0];

  return (
    <div className="w-full">
      {/* Desktop view (md+): vertical thumbnails on the left + large 3:4 image */}
      <div className="hidden md:flex gap-4 items-start w-full">
        {images.length > 1 && (
          <div
            className="flex flex-col gap-3 w-16 lg:w-20 shrink-0"
            role="tablist"
            aria-label={productTitle}
          >
            {images.map((img, idx) => {
              const isSelected = selectedIndex === idx;
              return (
                <button
                  key={img.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={format(t.thumbnailAria, {
                    index: idx + 1,
                    total: images.length,
                  })}
                  onClick={() => setSelectedIndex(idx)}
                  className={`relative aspect-[3/4] w-full overflow-hidden rounded-md border transition-all focus:outline-none focus:ring-2 focus:ring-brand min-h-[44px] ${
                    isSelected
                      ? "border-brand ring-2 ring-brand opacity-100"
                      : "border-line opacity-70 hover:opacity-100"
                  }`}
                >
                  <Image
                    src={publicImageUrl(img.storagePath)}
                    alt={img.altText || `${productTitle} - ${idx + 1}`}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </button>
              );
            })}
          </div>
        )}

        <div className="relative aspect-[3/4] flex-1 overflow-hidden rounded-md border border-line bg-surface">
          <Image
            src={publicImageUrl(currentImage.storagePath)}
            alt={currentImage.altText || productTitle}
            fill
            priority
            sizes="(max-width: 1024px) 50vw, 600px"
            className="object-cover transition-opacity duration-300"
          />
        </div>
      </div>

      {/* Mobile view (<md): horizontal scroll-snap carousel + counter/dots */}
      <div className="md:hidden flex flex-col gap-2 w-full">
        <div className="relative w-full overflow-hidden rounded-md border border-line bg-surface">
          <div
            ref={carouselRef}
            onScroll={handleScroll}
            className="flex w-full overflow-x-auto snap-x snap-mandatory scrollbar-none"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="relative min-w-full aspect-[3/4] snap-center shrink-0 overflow-hidden"
              >
                <Image
                  src={publicImageUrl(img.storagePath)}
                  alt={img.altText || `${productTitle} - ${idx + 1}`}
                  fill
                  priority={idx === 0}
                  sizes="100vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>

          {images.length > 1 && (
            <div className="absolute bottom-3 right-3 rounded-full bg-ink/75 px-2.5 py-1 text-xs text-white backdrop-blur-xs select-none">
              {format(t.imageCounter, {
                current: selectedIndex + 1,
                total: images.length,
              })}
            </div>
          )}
        </div>

        {/* Dots indicator on mobile */}
        {images.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 py-2">
            {images.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => scrollTo(idx)}
                aria-label={format(t.thumbnailAria, {
                  index: idx + 1,
                  total: images.length,
                })}
                className="min-h-[44px] min-w-[32px] flex items-center justify-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all ${
                    selectedIndex === idx ? "w-6 bg-brand" : "w-1.5 bg-line hover:bg-muted"
                  }`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
