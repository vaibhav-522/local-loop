'use client';

import * as React from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/**
 * Accessible form field wrapper: label, description and error announcement
 * compatible with React Hook Form register/error objects.
 */
export const FormField = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & {
    id: string;
    label: string;
    error?: string;
    description?: string;
    required?: boolean;
  }
>(({ id, label, error, description, required, className, children, ...props }, ref) => (
  <div ref={ref} className={cn('space-y-1.5', className)} {...props}>
    <Label htmlFor={id}>
      {label}
      {required ? (
        <span aria-hidden className="ml-0.5 text-destructive">
          *
        </span>
      ) : null}
    </Label>
    {children}
    {description && !error ? (
      <p id={`${id}-description`} className="text-xs text-muted-foreground">
        {description}
      </p>
    ) : null}
    {error ? (
      <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive">
        {error}
      </p>
    ) : null}
  </div>
));
FormField.displayName = 'FormField';
