"use client";

import { useState, useTransition } from "react";

import { addToCart } from "@/actions/cart";

export function AddToCartButton({
  variantId,
  disabled = false,
}: {
  variantId: string;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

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
              setError(e instanceof Error ? e.message : "No se pudo agregar al carrito");
            }
          })
        }
        className="rounded bg-neutral-900 px-3 py-1.5 text-xs text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "Agregando..." : added ? "Agregado ✓" : "Agregar"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
