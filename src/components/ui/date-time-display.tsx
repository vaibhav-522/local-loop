import { Clock, Globe } from 'lucide-react';
import { formatEventDate, formatEventDateTime, formatEventTime, timezoneLabel } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** Renders an event date/time in the event's own timezone with a tz label. */
export function DateTimeDisplay({
  startAt,
  endAt,
  timezone = 'Asia/Kolkata',
  mode = 'full',
  showTimezone = true,
  className,
}: {
  startAt: Date | string;
  endAt?: Date | string;
  timezone?: string;
  mode?: 'full' | 'date' | 'time';
  showTimezone?: boolean;
  className?: string;
}) {
  const tz = timezoneLabel(timezone);
  const text =
    mode === 'date'
      ? formatEventDate(startAt, timezone)
      : mode === 'time'
        ? formatEventTime(startAt, timezone)
        : formatEventDateTime(startAt, timezone);

  return (
    <time
      dateTime={new Date(startAt).toISOString()}
      className={cn('inline-flex items-center gap-1.5', className)}
      title={`${text} (${tz})`}
    >
      {mode === 'time' ? (
        <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      ) : (
        <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span>{text}</span>
      {showTimezone && mode !== 'time' ? (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Globe className="size-3" aria-hidden />
          {tz}
        </span>
      ) : null}
      {endAt && mode === 'full' ? (
        <span className="text-muted-foreground">
          {' '}
          – {formatEventTime(endAt, timezone)} {tz}
        </span>
      ) : null}
    </time>
  );
}
