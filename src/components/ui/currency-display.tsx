import { formatMinor } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Renders an integer minor-unit amount as localized currency. */
export function CurrencyDisplay({
  amountMinor,
  currency = 'INR',
  className,
  freeLabel = 'Free',
}: {
  amountMinor: number;
  currency?: string;
  className?: string;
  freeLabel?: string;
}) {
  if (amountMinor === 0) {
    return <span className={cn('font-medium text-success', className)}>{freeLabel}</span>;
  }
  return (
    <span className={cn('tabular-nums', className)}>
      {formatMinor(amountMinor, currency)}
    </span>
  );
}
