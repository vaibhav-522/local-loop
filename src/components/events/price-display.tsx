import { CurrencyDisplay } from '@/components/ui/currency-display';
import { cn } from '@/lib/utils';

/** Price line for event cards/details: "from ₹499" or "Free". */
export function PriceDisplay({
  fromMinor,
  currency = 'INR',
  className,
}: {
  fromMinor: number;
  currency?: string;
  className?: string;
}) {
  const isFree = fromMinor === 0;
  return (
    <span className={cn('flex items-baseline gap-1', className)}>
      {fromMinor > 0 ? (
        <span className="text-xs text-muted-foreground">from</span>
      ) : null}
      <CurrencyDisplay
        amountMinor={fromMinor}
        currency={currency}
        className={cn('font-semibold', isFree ? 'text-success' : 'text-foreground')}
      />
    </span>
  );
}
