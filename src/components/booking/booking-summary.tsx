import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CurrencyDisplay } from '@/components/ui/currency-display';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import type { PricingResult } from '@/modules/bookings/pricing';
import { cn } from '@/lib/utils';

/** Transparent order breakdown: subtotal → fees → tax → total (server-computed). */
export function BookingSummary({
  eventTitle,
  venueName,
  city,
  startAt,
  timezone,
  pricing,
  className,
}: {
  eventTitle: string;
  venueName: string;
  city: string;
  startAt: Date | string;
  timezone: string;
  pricing: PricingResult;
  className?: string;
}) {
  return (
    <Card className={cn('sticky top-24', className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Order summary</CardTitle>
        <p className="text-sm font-medium">{eventTitle}</p>
        <div className="space-y-0.5 text-xs text-muted-foreground">
          <DateTimeDisplay startAt={startAt} timezone={timezone} mode="full" />
          <p>
            {venueName}, {city}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {pricing.lines.map((line) => (
          <div key={line.ticketName} className="flex items-start justify-between gap-3">
            <span>
              {line.ticketName}{' '}
              <span className="text-muted-foreground">× {line.quantity}</span>
            </span>
            <span className="tabular-nums">
              <CurrencyDisplay amountMinor={line.lineTotalMinor} currency={pricing.currency} />
            </span>
          </div>
        ))}
        <div className="h-px bg-border" />
        <Row label="Subtotal" value={pricing.subtotalMinor} currency={pricing.currency} />
        <Row label="Booking fee" value={pricing.feeMinor} currency={pricing.currency} />
        <Row label="Tax (GST)" value={pricing.taxMinor} currency={pricing.currency} />
        {pricing.discountMinor > 0 ? (
          <Row
            label="Discount"
            value={-pricing.discountMinor}
            currency={pricing.currency}
            tone="text-success"
          />
        ) : null}
        <div className="h-px bg-border" />
        <div className="flex items-center justify-between text-base font-semibold">
          <span>Total</span>
          <CurrencyDisplay
            amountMinor={pricing.totalMinor}
            currency={pricing.currency}
            className="font-semibold"
          />
        </div>
        <p className="pt-1 text-xs text-muted-foreground">
          All fees shown before you pay. Prototype: payments are simulated — no real money is
          charged.
        </p>
      </CardContent>
    </Card>
  );
}

function Row({
  label,
  value,
  currency,
  tone,
}: {
  label: string;
  value: number;
  currency: string;
  tone?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between text-muted-foreground', tone)}>
      <span>{label}</span>
      <span className="tabular-nums">
        <CurrencyDisplay amountMinor={value} currency={currency} freeLabel="₹0.00" />
      </span>
    </div>
  );
}
