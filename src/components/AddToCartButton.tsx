"use client";

import { useState, useTransition } from "react";

import { addToCart } from "@/actions/cart";

export interface AddToCartButtonLabels {
  add?: string;
  adding?: string;
  added?: string;
  errorDefault?: string;
}

export function AddToCartButton({
  variantId,
  disabled = false,
  labels,
}: {
  variantId: string;
  disabled?: boolean;
  labels?: AddToCartButtonLabels;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

  const addText = labels?.add ?? "Agregar";
  const addingText = labels?.adding ?? "Agregando...";
  const addedText = labels?.added ?? "Agregado ✓";
  const errorText = labels?.errorDefault ?? "No se pudo agregar al carrito";

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() =>
          startTransition(async () => {
            try {
              await addToCart(variantId, 1);
              setError(null);
              setAdded(true);
            } catch (e) {
              setError(e instanceof Error ? e.message : errorText);
            }
          })
        }
        className="rounded-md bg-brand px-3 py-1.5 text-xs text-white hover:bg-brand-hover transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? addingText : added ? addedText : addText}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
