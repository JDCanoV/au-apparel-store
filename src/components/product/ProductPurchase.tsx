"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { addToCart } from "@/actions/cart";
import { ReferencePrice } from "@/components/ReferencePrice";
import type { FxRates } from "@/lib/fx";
import { format } from "@/lib/i18n/format";
import type { ProductMessages } from "@/lib/i18n/messages/product";
import { formatAud } from "@/lib/money";
import type { ProductColorItem, ProductColorVariantItem } from "@/lib/product-colors";

export interface VariantData {
  id: string;
  title: string;
  sku: string;
  priceCents: number;
  compareAtCents: number | null;
  position: number;
  status: string;
  trackInventory: boolean;
  allowBackorder: boolean;
  stockAvailable: number | null;
}

export interface ProductPurchaseProps {
  variants: VariantData[];
  rates: FxRates | null;
  t: ProductMessages["purchase"];
  colors?: ProductColorItem[];
  selectedColorId?: string;
  onSelectColor?: (colorId: string) => void;
}

function isVariantSoldOut(variant: {
  trackInventory: boolean;
  allowBackorder: boolean;
  stockAvailable: number | null;
}): boolean {
  return (
    variant.trackInventory &&
    !variant.allowBackorder &&
    (variant.stockAvailable ?? 0) <= 0
  );
}

function isColorSoldOut(c: ProductColorItem): boolean {
  return c.variants.length > 0 && c.variants.every((v) => isVariantSoldOut(v));
}

function getMaxQuantity(variant: {
  trackInventory: boolean;
  allowBackorder: boolean;
  stockAvailable: number | null;
}): number {
  if (variant.trackInventory && !variant.allowBackorder) {
    const available = variant.stockAvailable ?? 0;
    return Math.min(10, Math.max(1, available));
  }
  return 10;
}

export function ProductPurchase({
  variants,
  rates,
  t,
  colors,
  selectedColorId,
  onSelectColor,
}: ProductPurchaseProps) {
  const router = useRouter();

  const isColorProduct = Boolean(colors && colors.length > 0);

  const selectedColor = useMemo(() => {
    if (!isColorProduct) return null;
    return colors!.find((c) => c.id === selectedColorId) ?? colors![0];
  }, [isColorProduct, colors, selectedColorId]);

  // For products with colors, track size across color switches
  const [selectedSize, setSelectedSize] = useState<string>(() => {
    if (!isColorProduct || !selectedColor) return "";
    const firstWithStock = selectedColor.variants.find(
      (v) => !isVariantSoldOut(v),
    );
    return (firstWithStock ?? selectedColor.variants[0])?.size ?? "";
  });

  const prevColorIdRef = useRef<string | null>(selectedColor?.id ?? null);
  useEffect(() => {
    if (!selectedColor) return;
    if (prevColorIdRef.current !== selectedColor.id) {
      prevColorIdRef.current = selectedColor.id;
      setSelectedSize((prevSize) => {
        // If current size exists in new color, preserve it
        const match = selectedColor.variants.find((v) => v.size === prevSize);
        if (match) {
          return prevSize;
        }
        // Otherwise choose the first available (in stock, or first)
        const firstAvailable = selectedColor.variants.find(
          (v) => !isVariantSoldOut(v),
        );
        return (firstAvailable ?? selectedColor.variants[0])?.size ?? "";
      });
    }
  }, [selectedColor]);

  const activeColorVariant = useMemo(() => {
    if (!selectedColor) return null;
    return (
      selectedColor.variants.find((v) => v.size === selectedSize) ??
      selectedColor.variants.find((v) => !isVariantSoldOut(v)) ??
      selectedColor.variants[0]
    );
  }, [selectedColor, selectedSize]);

  // For products without colors
  const initialVariant = useMemo(() => {
    return variants.find((v) => !isVariantSoldOut(v)) ?? variants[0];
  }, [variants]);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    initialVariant?.id ?? "",
  );

  const selectedVariant = useMemo(() => {
    return variants.find((v) => v.id === selectedVariantId) ?? variants[0];
  }, [variants, selectedVariantId]);

  const [quantity, setQuantity] = useState<number>(1);
  const [isPending, startTransition] = useTransition();
  const [isAdded, setIsAdded] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isColorProduct && !selectedVariant) {
    return (
      <div className="rounded-md border border-line bg-surface p-4 text-xs text-muted">
        {t.outOfStock}
      </div>
    );
  }

  const colorSoldOut = selectedColor ? isColorSoldOut(selectedColor) : false;
  const soldOut = isColorProduct
    ? colorSoldOut || (activeColorVariant ? isVariantSoldOut(activeColorVariant) : true)
    : selectedVariant
      ? isVariantSoldOut(selectedVariant)
      : true;

  const maxQty = isColorProduct
    ? activeColorVariant
      ? getMaxQuantity(activeColorVariant)
      : 10
    : selectedVariant
      ? getMaxQuantity(selectedVariant)
      : 10;

  const handleSelectVariant = (variant: VariantData) => {
    if (isVariantSoldOut(variant)) return;
    setSelectedVariantId(variant.id);
    setIsAdded(false);
    setErrorMessage(null);
    const newMax = getMaxQuantity(variant);
    if (quantity > newMax) {
      setQuantity(newMax);
    }
  };

  const handleSelectSize = (variant: ProductColorVariantItem) => {
    if (isVariantSoldOut(variant)) return;
    setSelectedSize(variant.size);
    setIsAdded(false);
    setErrorMessage(null);
    const newMax = getMaxQuantity(variant);
    if (quantity > newMax) {
      setQuantity(newMax);
    }
  };

  const handleDecreaseQuantity = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
    setIsAdded(false);
    setErrorMessage(null);
  };

  const handleIncreaseQuantity = () => {
    setQuantity((prev) => Math.min(maxQty, prev + 1));
    setIsAdded(false);
    setErrorMessage(null);
  };

  const handleAddToCart = () => {
    const targetVariantId = isColorProduct
      ? activeColorVariant?.id
      : selectedVariant?.id;

    if (!targetVariantId || soldOut || isPending) return;

    startTransition(async () => {
      try {
        setErrorMessage(null);
        await addToCart(targetVariantId, quantity);
        setIsAdded(true);
        router.refresh();
      } catch (err) {
        setIsAdded(false);
        setErrorMessage(
          err instanceof Error ? err.message : t.errorAdding,
        );
      }
    });
  };

  const displayPriceCents = isColorProduct
    ? selectedColor!.priceCents
    : selectedVariant.priceCents;

  const displayCompareAtCents = isColorProduct
    ? selectedColor!.compareAtPriceCents
    : selectedVariant.compareAtCents;

  const showLowStock = isColorProduct
    ? activeColorVariant &&
      activeColorVariant.trackInventory &&
      !activeColorVariant.allowBackorder &&
      activeColorVariant.stockAvailable !== null &&
      activeColorVariant.stockAvailable > 0 &&
      activeColorVariant.stockAvailable <= 5
    : selectedVariant &&
      selectedVariant.trackInventory &&
      !selectedVariant.allowBackorder &&
      selectedVariant.stockAvailable !== null &&
      selectedVariant.stockAvailable > 0 &&
      selectedVariant.stockAvailable <= 5;

  const availableStockCount = isColorProduct
    ? activeColorVariant?.stockAvailable ?? 0
    : selectedVariant?.stockAvailable ?? 0;

  return (
    <div className="space-y-6">
      {/* Price display: large price + compare_at + ReferencePrice */}
      <div className="space-y-1">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-3xl font-semibold tracking-tight text-ink">
            {formatAud(displayPriceCents)}
          </span>
          {displayCompareAtCents &&
            displayCompareAtCents > displayPriceCents && (
              <span className="text-sm text-subtle line-through">
                {formatAud(displayCompareAtCents)}
              </span>
            )}
        </div>
        <ReferencePrice cents={displayPriceCents} rates={rates} />
      </div>

      {/* Color swatches row if color product */}
      {isColorProduct && colors && selectedColor && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-muted">
              {t.color}:
            </span>
            <span className="text-xs font-medium text-ink">
              {selectedColor.name}
            </span>
          </div>
          <div
            className="flex flex-wrap items-center gap-1"
            role="radiogroup"
            aria-label={t.color}
          >
            {colors.map((c) => {
              const isSelected = c.id === selectedColor.id;
              const isColorDepleted = isColorSoldOut(c);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={
                    isColorDepleted ? `${c.name} - ${t.soldOut}` : c.name
                  }
                  onClick={() => {
                    onSelectColor?.(c.id);
                    setIsAdded(false);
                    setErrorMessage(null);
                  }}
                  className="relative flex h-11 w-11 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 cursor-pointer"
                >
                  <span
                    className={`relative h-7 w-7 rounded-full border border-black/15 transition-all flex items-center justify-center overflow-hidden ${
                      isSelected ? "ring-2 ring-brand ring-offset-2" : ""
                    } ${isColorDepleted ? "opacity-50" : ""}`}
                    style={{ backgroundColor: c.hex ?? "#E5E5E5" }}
                  >
                    {isColorDepleted && (
                      <svg
                        className="absolute inset-0 h-full w-full stroke-ink/70"
                        viewBox="0 0 28 28"
                        aria-hidden="true"
                      >
                        <line x1="2" y1="26" x2="26" y2="2" strokeWidth="1.5" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Variant / Size selector: pills */}
      <div className="space-y-2">
        <label className="block text-xs font-medium uppercase tracking-wider text-muted">
          {isColorProduct ? t.size : t.variant}
        </label>
        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-label={isColorProduct ? t.size : t.variant}
        >
          {isColorProduct && selectedColor
            ? selectedColor.variants.map((v) => {
                const isSelected = v.size === selectedSize;
                const vSoldOut = isVariantSoldOut(v);

                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-disabled={vSoldOut}
                    disabled={vSoldOut}
                    onClick={() => handleSelectSize(v)}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 py-2 text-xs font-medium transition-all ${
                      isSelected
                        ? "bg-brand text-white shadow-xs"
                        : vSoldOut
                          ? "cursor-not-allowed border border-line bg-surface text-muted line-through opacity-50"
                          : "border border-line bg-white text-ink hover:border-brand cursor-pointer"
                    }`}
                  >
                    <span>{v.size}</span>
                    {vSoldOut && (
                      <span className="sr-only"> - {t.soldOut}</span>
                    )}
                  </button>
                );
              })
            : variants.map((v) => {
                const isSelected = v.id === selectedVariant.id;
                const vSoldOut = isVariantSoldOut(v);

                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-disabled={vSoldOut}
                    disabled={vSoldOut}
                    onClick={() => handleSelectVariant(v)}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 py-2 text-xs font-medium transition-all ${
                      isSelected
                        ? "bg-brand text-white shadow-xs"
                        : vSoldOut
                          ? "cursor-not-allowed border border-line bg-surface text-muted line-through opacity-50"
                          : "border border-line bg-white text-ink hover:border-brand cursor-pointer"
                    }`}
                  >
                    <span>{v.title}</span>
                    {vSoldOut && (
                      <span className="sr-only"> - {t.soldOut}</span>
                    )}
                  </button>
                );
              })}
        </div>
      </div>

      {/* Stock indicators */}
      <div>
        {soldOut ? (
          <span className="inline-flex items-center rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200">
            {t.outOfStock}
          </span>
        ) : showLowStock ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
            <span>
              {format(t.onlyLeft, {
                count: availableStockCount,
              })}
            </span>
          </span>
        ) : null}
      </div>

      {/* Quantity stepper */}
      <div className="space-y-2">
        <label
          htmlFor="quantity-stepper"
          className="block text-xs font-medium uppercase tracking-wider text-muted"
        >
          {t.quantity}
        </label>
        <div
          id="quantity-stepper"
          className="inline-flex items-center rounded-md border border-line bg-white"
        >
          <button
            type="button"
            onClick={handleDecreaseQuantity}
            disabled={quantity <= 1 || soldOut || isPending}
            aria-label={t.decreaseQuantity}
            className="flex h-11 w-11 items-center justify-center text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30 transition-colors cursor-pointer"
          >
            <span className="text-lg leading-none">−</span>
          </button>
          <span
            className="flex h-11 min-w-[44px] items-center justify-center px-3 text-sm font-medium text-ink select-none"
            aria-live="polite"
          >
            {quantity}
          </span>
          <button
            type="button"
            onClick={handleIncreaseQuantity}
            disabled={quantity >= maxQty || soldOut || isPending}
            aria-label={t.increaseQuantity}
            className="flex h-11 w-11 items-center justify-center text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30 transition-colors cursor-pointer"
          >
            <span className="text-lg leading-none">+</span>
          </button>
        </div>
      </div>

      {/* Add to cart button */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={
            soldOut ||
            isPending ||
            (!isColorProduct && !selectedVariant) ||
            (isColorProduct && !activeColorVariant)
          }
          className="flex min-h-[44px] w-full items-center justify-center rounded-md bg-brand py-3 px-6 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {isPending ? t.adding : soldOut ? t.soldOut : t.addToCart}
        </button>

        {/* Added state feedback */}
        {isAdded && (
          <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 animate-in fade-in">
            <div className="flex items-center gap-2">
              <svg
                className="h-4 w-4 shrink-0 text-emerald-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              <span>{t.added}</span>
            </div>
            <Link
              href="/cart"
              className="font-medium text-brand underline hover:text-brand-hover shrink-0"
            >
              {t.viewCart}
            </Link>
          </div>
        )}

        {/* Error state */}
        {errorMessage && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 animate-in fade-in">
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
