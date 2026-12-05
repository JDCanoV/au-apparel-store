"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

import { format } from "@/lib/i18n/format";
import type { ProductMessages } from "@/lib/i18n/messages/product";
import { publicImageUrl } from "@/lib/product-image-utils";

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
  const thumbnailListRef = useRef<HTMLDivElement>(null);
  const activeThumbnailRef = useRef<HTMLButtonElement>(null);

  // Compare image IDs to detect list changes
  const imageIds = images.map((img) => img.id).join(",");
  const [prevImageIds, setPrevImageIds] = useState(imageIds);

  if (prevImageIds !== imageIds) {
    setPrevImageIds(imageIds);
    setSelectedIndex(0);
  }

  useEffect(() => {
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
    if (thumbnailListRef.current) {
      thumbnailListRef.current.scrollTop = 0;
    }
  }, [imageIds]);

  // Navigate to photo and optionally sync mobile carousel scroll
  const selectPhoto = useCallback(
    (index: number, smooth = true) => {
      if (images.length === 0) return;
      const validIndex = Math.max(0, Math.min(index, images.length - 1));
      setSelectedIndex(validIndex);
      const el = carouselRef.current;
      if (el && el.clientWidth > 0) {
        el.scrollTo({
          left: validIndex * el.clientWidth,
          behavior: smooth ? "smooth" : "auto",
        });
      }
    },
    [images.length],
  );

  const goToPrevious = useCallback(() => {
    if (images.length <= 1) return;
    const newIndex = selectedIndex > 0 ? selectedIndex - 1 : images.length - 1;
    selectPhoto(newIndex);
  }, [images.length, selectedIndex, selectPhoto]);

  const goToNext = useCallback(() => {
    if (images.length <= 1) return;
    const newIndex = selectedIndex < images.length - 1 ? selectedIndex + 1 : 0;
    selectPhoto(newIndex);
  }, [images.length, selectedIndex, selectPhoto]);

  // Scroll active thumbnail smoothly into view within the desktop thumbnail column
  useEffect(() => {
    const container = thumbnailListRef.current;
    const activeThumb = activeThumbnailRef.current;
    if (!container || !activeThumb) return;

    const containerTop = container.scrollTop;
    const containerBottom = containerTop + container.clientHeight;
    const thumbTop = activeThumb.offsetTop;
    const thumbBottom = thumbTop + activeThumb.clientHeight;

    if (thumbTop < containerTop) {
      container.scrollTo({ top: thumbTop, behavior: "smooth" });
    } else if (thumbBottom > containerBottom) {
      container.scrollTo({
        top: thumbBottom - container.clientHeight,
        behavior: "smooth",
      });
    }
  }, [selectedIndex]);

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

  // Keyboard navigation within the gallery: Left and Right arrows switch photos
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (images.length <= 1) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPrevious();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToNext();
      }
    },
    [images.length, goToPrevious, goToNext],
  );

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

  const currentImage = images[selectedIndex] ?? images[0];

  return (
    <div
      className="w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 rounded-lg"
      role="region"
      aria-roledescription={t.carousel}
      aria-label={productTitle}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      {/* Desktop view (md+): vertical thumbnails on the left + large 3:4 image */}
      <div className="hidden md:flex gap-4 items-stretch w-full">
        {images.length > 1 && (
          <div className="relative w-16 lg:w-20 shrink-0 self-stretch">
            <div
              ref={thumbnailListRef}
              className="absolute inset-0 overflow-y-auto flex flex-col gap-3 pr-1 py-0.5"
              style={{ scrollbarWidth: "thin" }}
            >
              {images.map((img, idx) => {
                const isSelected = selectedIndex === idx;
                return (
                  <button
                    key={img.id}
                    ref={isSelected ? activeThumbnailRef : null}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    aria-label={format(t.thumbnailAria, {
                      index: idx + 1,
                      total: images.length,
                    })}
                    onClick={() => selectPhoto(idx)}
                    className={`relative aspect-[3/4] w-full shrink-0 overflow-hidden rounded-md border transition-all focus:outline-none focus:ring-2 focus:ring-brand min-h-[44px] ${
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
          </div>
        )}

        <div className="relative aspect-[3/4] flex-1 overflow-hidden rounded-md border border-line bg-surface">
          <Image
            key={currentImage.id}
            src={publicImageUrl(currentImage.storagePath)}
            alt={currentImage.altText || productTitle}
            fill
            priority={selectedIndex === 0}
            loading={selectedIndex === 0 ? "eager" : undefined}
            sizes="(max-width: 1024px) 50vw, 600px"
            className="object-cover transition-opacity duration-300"
          />

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={goToPrevious}
                aria-label={t.previousImage}
                className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] h-11 w-11 rounded-full bg-surface/85 hover:bg-surface text-ink border border-line/60 shadow-xs backdrop-blur-xs flex items-center justify-center transition-all focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>

              <button
                type="button"
                onClick={goToNext}
                aria-label={t.nextImage}
                className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] h-11 w-11 rounded-full bg-surface/85 hover:bg-surface text-ink border border-line/60 shadow-xs backdrop-blur-xs flex items-center justify-center transition-all focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </>
          )}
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
                  key={img.id}
                  src={publicImageUrl(img.storagePath)}
                  alt={img.altText || `${productTitle} - ${idx + 1}`}
                  fill
                  priority={idx === 0}
                  loading={idx === 0 ? "eager" : undefined}
                  sizes="(max-width: 767px) 100vw, 1px"
                  className="object-cover"
                />
              </div>
            ))}
          </div>

          {images.length > 1 && (
            <div
              aria-live="polite"
              className="absolute bottom-3 right-3 rounded-full bg-ink/75 px-2.5 py-1 text-xs text-white backdrop-blur-xs select-none"
            >
              {format(t.imageCounter, {
                current: selectedIndex + 1,
                total: images.length,
              })}
            </div>
          )}
        </div>

        {/* Dots indicator on mobile: only if images.length > 1 and <= 8 */}
        {images.length > 1 && images.length <= 8 && (
          <div className="flex items-center justify-center gap-1.5 py-2">
            {images.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => selectPhoto(idx)}
                aria-label={format(t.thumbnailAria, {
                  index: idx + 1,
                  total: images.length,
                })}
                aria-current={selectedIndex === idx ? "true" : undefined}
                className="min-h-[44px] min-w-[32px] flex items-center justify-center cursor-pointer"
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
