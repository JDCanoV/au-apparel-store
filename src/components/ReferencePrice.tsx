import { formatReference, type FxRates } from "@/lib/fx";

export interface ReferencePriceProps {
  cents: number;
  rates: FxRates | null;
  className?: string;
}

export function ReferencePrice({ cents, rates, className }: ReferencePriceProps) {
  if (!rates) {
    return null;
  }

  const formatted = formatReference(cents, rates);

  return (
    <span className={`block text-xs text-neutral-500 ${className ?? ""}`.trim()}>
      {formatted}
    </span>
  );
}

export default ReferencePrice;
