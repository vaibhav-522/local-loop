import { z } from 'zod';
import { emailSchema, nameSchema } from './common';

/** Checkout: ticket selection + customer details + simulated payment. */

export const ticketSelectionSchema = z.object({
  eventSlug: z.string().min(1),
  selections: z
    .array(
      z.object({
        ticketTypeId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(50),
      }),
    )
    .min(1, 'Select at least one ticket.')
    .max(10),
  idempotencyKey: z.string().uuid(),
});
export type TicketSelectionInput = z.infer<typeof ticketSelectionSchema>;

export const checkoutFormSchema = z.object({
  customerName: nameSchema,
  customerEmail: emailSchema,
  customerPhone: z
    .string()
    .trim()
    .regex(/^[+0-9()\-\s]{7,20}$/, 'Enter a valid phone number.')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  acceptTerms: z.literal(true, {
    message: 'You must accept the event terms and cancellation policy.',
  }),
});
export type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

/**
 * Simulated payment outcomes. The prototype never collects card data —
 * there is intentionally NO card number / CVV field anywhere.
 */
export const PAYMENT_OUTCOMES = ['SUCCESS', 'FAILURE', 'CANCELLATION'] as const;
export type PaymentOutcome = (typeof PAYMENT_OUTCOMES)[number];

export const simulatedPaymentSchema = z.object({
  bookingId: z.string().min(1),
  outcome: z.enum(PAYMENT_OUTCOMES),
  idempotencyKey: z.string().uuid(),
});
export type SimulatedPaymentInput = z.infer<typeof simulatedPaymentSchema>;

export const cancellationSchema = z.object({
  bookingReference: z.string().min(6),
  reason: z
    .string()
    .trim()
    .min(5, 'Tell us why you are cancelling (at least 5 characters).')
    .max(500),
});

export const checkInSchema = z.object({
  eventSlug: z.string().min(1),
  ticketCode: z
    .string()
    .trim()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid ticket code format.'),
});
