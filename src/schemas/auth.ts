import { z } from 'zod';
import { emailSchema, nameSchema, passwordSchema } from './common';

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, {
      message: 'You must accept the terms to create an account.',
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
export type RegisterValues = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

/** Form-only schema used by the /reset-password page (token comes from the URL). */
export const resetPasswordFormSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;

export const profileUpdateSchema = z.object({
  name: nameSchema,
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9()\-\s]{7,20}$/, 'Enter a valid phone number.')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
});

/** Admin user management. Role changes are server-side only. */
export const adminUserUpdateSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['CUSTOMER', 'ORGANIZER', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
  reason: z.string().trim().min(3, 'An audit reason is required.').max(300),
});
