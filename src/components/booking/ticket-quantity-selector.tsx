'use client';

import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Accessible −/+ quantity control with min/max bounds. */
export function TicketQuantitySelector({
  value,
  onChange,
  min = 1,
  max = 10,
  label,
  disabled = false,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  label: string;
  disabled?: boolean;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div
      role="group"
      aria-label={`Quantity for ${label}`}
      className="inline-flex items-center gap-1 rounded-md border bg-card p-1"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Decrease quantity of ${label}`}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        className="size-8"
      >
        <Minus className="size-3.5" />
      </Button>
      <output
        aria-live="polite"
        className="w-8 text-center text-sm font-medium tabular-nums"
      >
        {value}
      </output>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Increase quantity of ${label}`}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        className="size-8"
      >
        <Plus className="size-3.5" />
      </Button>
    </div>
  );
}
