"use client";

import { useTransition } from "react";

import { removeCartItem, updateCartItem } from "@/actions/cart";
import { format } from "@/lib/i18n/format";

export interface CartItemControlsProps {
  itemId: string;
  quantity: number;
  productTitle: string;
  variantTitle?: string;
  labels: {
    remove: string;
    removeAria: string;
    decreaseQuantity: string;
    increaseQuantity: string;
    quantityAria: string;
  };
}

export function CartItemControls({
  itemId,
  quantity,
  productTitle,
  variantTitle,
  labels,
}: CartItemControlsProps) {
  const [isPending, startTransition] = useTransition();

  const handleUpdate = (newQty: number) => {
    if (newQty < 1 || newQty > 20) return;
    startTransition(async () => {
      await updateCartItem(itemId, newQty);
    });
  };

  const handleRemove = () => {
    startTransition(async () => {
      await removeCartItem(itemId);
    });
  };

  const titleWithVariant = variantTitle ? `${productTitle} (${variantTitle})` : productTitle;

  return (
    <div className="flex items-center gap-4">
      {/* Controles de cantidad con touch targets >= 44px */}
      <div className="inline-flex items-center rounded-md border border-line bg-white">
        <button
          type="button"
          disabled={isPending || quantity <= 1}
          onClick={() => handleUpdate(quantity - 1)}
          aria-label={format(labels.decreaseQuantity, { title: titleWithVariant })}
          className="flex min-h-[44px] min-w-[40px] items-center justify-center text-ink transition hover:text-brand disabled:cursor-not-allowed disabled:opacity-30"
        >
          <span className="text-base font-medium leading-none">−</span>
        </button>

        <span
          className="min-w-8 text-center text-xs font-medium tabular-nums text-ink"
          aria-label={format(labels.quantityAria, { title: titleWithVariant })}
        >
          {quantity}
        </span>

        <button
          type="button"
          disabled={isPending || quantity >= 20}
          onClick={() => handleUpdate(quantity + 1)}
          aria-label={format(labels.increaseQuantity, { title: titleWithVariant })}
          className="flex min-h-[44px] min-w-[40px] items-center justify-center text-ink transition hover:text-brand disabled:cursor-not-allowed disabled:opacity-30"
        >
          <span className="text-base font-medium leading-none">+</span>
        </button>
      </div>

      {/* Botón quitar */}
      <button
        type="button"
        disabled={isPending}
        onClick={handleRemove}
        aria-label={format(labels.removeAria, { title: titleWithVariant })}
        className="flex min-h-[44px] items-center px-1 text-xs text-muted underline decoration-line underline-offset-4 transition hover:text-ink disabled:opacity-40"
      >
        {labels.remove}
      </button>
    </div>
  );
}
