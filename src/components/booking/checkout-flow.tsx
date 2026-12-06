'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, ShieldCheck, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TicketQuantitySelector } from '@/components/booking/ticket-quantity-selector';
import { BookingSummary } from '@/components/booking/booking-summary';
import { CurrencyDisplay } from '@/components/ui/currency-display';
import {
  confirmPaymentAction,
  startBookingAction,
  type PayResult,
  type StartBookingResult,
} from '@/modules/bookings/actions';
import { checkoutFormSchema, type CheckoutFormValues } from '@/schemas/booking';
import type { PricingResult } from '@/modules/bookings/pricing';

export interface CheckoutTicketType {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  /** The ticket type's own currency — orders mixing currencies are rejected. */
  currency: string;
  available: number;
  minPerOrder: number;
  maxPerOrder: number;
}

export interface CheckoutEvent {
  slug: string;
  title: string;
  venueName: string;
  city: string;
  startAt: string;
  timezone: string;
}

type Step = 'details' | 'payment';

export function CheckoutFlow({
  event,
  tickets,
  defaultName,
  defaultEmail,
  defaultPhone,
  idempotencyKey,
  paymentKey,
}: {
  event: CheckoutEvent;
  tickets: CheckoutTicketType[];
  defaultName?: string;
  defaultEmail?: string;
  defaultPhone?: string;
  /** Server-generated UUIDs — stable across SSR/hydration and safe retries. */
  idempotencyKey: string;
  paymentKey: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('details');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reservation, setReservation] = useState<StartBookingResult | null>(null);
  const [payResult, setPayResult] = useState<PayResult | null>(null);

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const selectable = useMemo(() => tickets.filter((t) => t.available > 0), [tickets]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: {
      customerName: defaultName ?? '',
      customerEmail: defaultEmail ?? '',
      customerPhone: defaultPhone ?? '',
      acceptTerms: false as unknown as true,
    },
  });

  async function onDetails(values: CheckoutFormValues) {
    setError(null);
    const selections = Object.entries(quantities)
      .filter(([, q]) => q > 0)
      .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));
    if (selections.length === 0) {
      setError('Select at least one ticket to continue.');
      return;
    }

    setBusy(true);
    try {
      const result = await startBookingAction({
        eventSlug: event.slug,
        selections,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
        customerPhone: values.customerPhone,
        idempotencyKey,
      });
      if (!result.ok || !result.bookingId) {
        setError(result.error ?? 'Could not reserve tickets.');
        return;
      }
      setReservation(result);
      setStep('payment');
    } catch {
      setError('Could not reserve tickets. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onPay(outcome: 'SUCCESS' | 'FAILURE' | 'CANCELLATION') {
    if (!reservation?.bookingId) return;
    setBusy(true);
    setError(null);
    try {
      const result = await confirmPaymentAction({
        bookingId: reservation.bookingId,
        outcome,
        idempotencyKey: paymentKey,
      });
      if (!result.ok) {
        setError(result.error ?? 'Payment could not be processed.');
        setPayResult(result);
        return;
      }
      setPayResult(result);
      const params = new URLSearchParams({
        ref: result.reference ?? reservation.reference ?? '',
        ...(result.ticketCodes?.length ? { tickets: result.ticketCodes.join(',') } : {}),
      });
      router.push(
        result.status === 'CONFIRMED'
          ? `/checkout/success?${params}`
          : `/checkout/failed?${params}`,
      );
      router.refresh();
    } catch {
      setError('Payment could not be processed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Pricing preview shown while selecting (final price is always server-computed).
  const preview: PricingResult | null = reservation?.pricing ?? null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {error ? (
          <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        {step === 'details' ? (
          <Card>
            <CardHeader>
              <CardTitle>1. Choose your tickets</CardTitle>
              <CardDescription>
                Select quantities, then enter the attendee details. Payments are simulated.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onDetails)} className="space-y-5" noValidate>
                <fieldset className="space-y-3">
                  <legend className="mb-2 text-sm font-medium">Ticket types</legend>
                  {selectable.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No tickets are currently available for this event.
                    </p>
                  ) : (
                    selectable.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-4 rounded-md border p-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium">{t.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {t.priceMinor === 0 ? (
                              'Free'
                            ) : (
                              <CurrencyDisplay amountMinor={t.priceMinor} currency={t.currency} />
                            )}{' '}
                            · {t.available} available
                          </p>
                          {t.description ? (
                            <p className="mt-1 text-xs text-muted-foreground">{t.description}</p>
                          ) : null}
                        </div>
                        <TicketQuantitySelector
                          value={quantities[t.id] ?? 0}
                          min={0}
                          max={Math.min(t.maxPerOrder, t.available)}
                          label={t.name}
                          onChange={(next) =>
                            setQuantities((q) => ({ ...q, [t.id]: next }))
                          }
                        />
                      </div>
                    ))
                  )}
                </fieldset>

                <div className="h-px bg-border" />

                <div className="space-y-4">
                  <h3 className="text-sm font-medium">Attendee details</h3>
                  <div className="space-y-1.5">
                    <Label htmlFor="customerName">Full name</Label>
                    <Input
                      id="customerName"
                      autoComplete="name"
                      aria-invalid={!!errors.customerName}
                      {...register('customerName')}
                    />
                    {errors.customerName ? (
                      <p role="alert" className="text-xs font-medium text-destructive">
                        {errors.customerName.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="customerEmail">Email (tickets sent here)</Label>
                      <Input
                        id="customerEmail"
                        type="email"
                        autoComplete="email"
                        aria-invalid={!!errors.customerEmail}
                        {...register('customerEmail')}
                      />
                      {errors.customerEmail ? (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {errors.customerEmail.message}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="customerPhone">Phone (optional)</Label>
                      <Input
                        id="customerPhone"
                        type="tel"
                        autoComplete="tel"
                        aria-invalid={!!errors.customerPhone}
                        {...register('customerPhone')}
                      />
                      {errors.customerPhone ? (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {errors.customerPhone.message}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <input
                      id="acceptTerms"
                      type="checkbox"
                      className="mt-0.5 size-4 rounded border-input accent-brand-600"
                      aria-invalid={!!errors.acceptTerms}
                      {...register('acceptTerms')}
                    />
                    <Label htmlFor="acceptTerms" className="font-normal leading-snug">
                      I accept the event terms and cancellation policy.
                    </Label>
                  </div>
                  {errors.acceptTerms ? (
                    <p role="alert" className="text-xs font-medium text-destructive">
                      {errors.acceptTerms.message}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden /> Reserving…
                    </>
                  ) : (
                    'Reserve tickets'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>2. Complete simulated payment</CardTitle>
              <CardDescription>
                Booking <span className="font-mono">{reservation?.reference}</span> is held for 15
                minutes. Choose a test outcome — no real money is charged.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <p>
                  This is a <strong>simulation</strong>. No card details are collected and no payment
                  is processed.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Button
                  type="button"
                  onClick={() => onPay('SUCCESS')}
                  disabled={busy}
                  className="w-full"
                >
                  {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Pay successfully
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onPay('FAILURE')}
                  disabled={busy}
                  className="w-full"
                >
                  Simulate failure
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onPay('CANCELLATION')}
                  disabled={busy}
                  className="w-full"
                >
                  Cancel payment
                </Button>
              </div>
              {payResult && !payResult.ok ? (
                <p className="text-sm text-destructive">{payResult.error}</p>
              ) : null}
            </CardContent>
          </Card>
        )}
      </div>

      <aside>
        {preview ? (
          <BookingSummary
            eventTitle={event.title}
            venueName={event.venueName}
            city={event.city}
            startAt={event.startAt}
            timezone={event.timezone}
            pricing={preview}
          />
        ) : (
          <Card className="sticky top-24">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Your order</CardTitle>
              <CardDescription>{event.title}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Ticket className="size-4" aria-hidden />
                Select tickets to see the price breakdown.
              </p>
            </CardContent>
          </Card>
        )}
      </aside>
    </div>
  );
}
