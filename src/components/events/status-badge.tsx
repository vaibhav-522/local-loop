import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const CONFIG: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' }
> = {
  DRAFT: { label: 'Draft', variant: 'secondary' },
  SUBMITTED: { label: 'In review', variant: 'warning' },
  PUBLISHED: { label: 'Published', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'destructive' },
  UNPUBLISHED: { label: 'Unpublished', variant: 'warning' },
  CANCELLED: { label: 'Cancelled', variant: 'destructive' },
  PENDING: { label: 'Pending', variant: 'secondary' },
  AWAITING_PAYMENT: { label: 'Awaiting payment', variant: 'warning' },
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  EXPIRED: { label: 'Expired', variant: 'secondary' },
  FAILED: { label: 'Failed', variant: 'destructive' },
  ISSUED: { label: 'Valid', variant: 'success' },
  CHECKED_IN: { label: 'Checked in', variant: 'success' },
  SUCCEEDED: { label: 'Succeeded', variant: 'success' },
  REFUNDED: { label: 'Refunded', variant: 'secondary' },
};

/** Human status pill for events, bookings, tickets and payments. Accepts any status string. */
export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const cfg = CONFIG[status] ?? { label: status, variant: 'outline' as const };
  return (
    <Badge variant={cfg.variant} className={cn('uppercase tracking-wide', className)}>
      {cfg.label}
    </Badge>
  );
}
