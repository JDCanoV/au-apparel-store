"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { addToCart } from "@/actions/cart";
import { ReferencePrice } from "@/components/ReferencePrice";
import type { FxRates } from "@/lib/fx";
import { format } from "@/lib/i18n/format";
import type { ProductMessages } from "@/lib/i18n/messages/product";
import { formatAud } from "@/lib/money";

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
}

function isVariantSoldOut(variant: VariantData): boolean {
  return (
    variant.trackInventory &&
    !variant.allowBackorder &&
    (variant.stockAvailable ?? 0) <= 0
  );
}

function getMaxQuantity(variant: VariantData): number {
  if (variant.trackInventory && !variant.allowBackorder) {
    const available = variant.stockAvailable ?? 0;
    return Math.min(10, Math.max(1, available));
  }
  return 10;
}

export function ProductPurchase({ variants, rates, t }: ProductPurchaseProps) {
  const router = useRouter();

  // Select first in-stock variant if available, otherwise first variant
  const initialVariant = useMemo(() => {
    return variants.find((v) => !isVariantSoldOut(v)) ?? variants[0];
  }, [variants]);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    initialVariant?.id ?? "",
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [isPending, startTransition] = useTransition();
  const [isAdded, setIsAdded] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedVariant = useMemo(() => {
    return variants.find((v) => v.id === selectedVariantId) ?? variants[0];
  }, [variants, selectedVariantId]);

  if (!selectedVariant) {
    return (
      <div className="rounded-md border border-line bg-surface p-4 text-xs text-muted">
        {t.outOfStock}
      </div>
    );
  }

  const soldOut = isVariantSoldOut(selectedVariant);
  const maxQty = getMaxQuantity(selectedVariant);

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
    if (soldOut || isPending) return;

    startTransition(async () => {
      try {
        setErrorMessage(null);
        await addToCart(selectedVariant.id, quantity);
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

  const showLowStock =
    selectedVariant.trackInventory &&
    !selectedVariant.allowBackorder &&
    selectedVariant.stockAvailable !== null &&
    selectedVariant.stockAvailable > 0 &&
    selectedVariant.stockAvailable <= 5;

  return (
    <div className="space-y-6">
      {/* Price display: large price + compare_at + ReferencePrice */}
      <div className="space-y-1">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-3xl font-semibold tracking-tight text-ink">
            {formatAud(selectedVariant.priceCents)}
          </span>
          {selectedVariant.compareAtCents &&
            selectedVariant.compareAtCents > selectedVariant.priceCents && (
              <span className="text-sm text-muted/60 line-through">
                {formatAud(selectedVariant.compareAtCents)}
              </span>
            )}
        </div>
        <ReferencePrice cents={selectedVariant.priceCents} rates={rates} />
      </div>

      {/* Variant selector: pills */}
      {variants.length > 0 && (
        <div className="space-y-2">
          <label className="block text-xs font-medium uppercase tracking-wider text-muted">
            {t.variant}
          </label>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.variant}>
            {variants.map((v) => {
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
                        : "border border-line bg-white text-ink hover:border-brand"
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
      )}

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
                count: selectedVariant.stockAvailable ?? 0,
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
            className="flex h-11 w-11 items-center justify-center text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30 transition-colors"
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
            className="flex h-11 w-11 items-center justify-center text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-30 transition-colors"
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
          disabled={soldOut || isPending || !selectedVariant}
          className="flex min-h-[44px] w-full items-center justify-center rounded-md bg-brand py-3 px-6 text-sm font-medium text-white shadow-xs transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? t.adding : soldOut ? t.outOfStock : t.addToCart}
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
