import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import { formatMinor } from '@/lib/money';

/** Admin-only CSV export of bookings (sanitized, no PII beyond what's needed). */
export async function GET(request: Request) {
  const user = await getSessionUser();
  try {
    requireRole(user, 'ADMIN');
  } catch {
    return new Response('Unauthorized', { status: 401 });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const where: Record<string, unknown> = {};
  if (from || to) {
    // Strict date-only validation (YYYY-MM-DD) — an invalid value must be a
    // clean 400, not an Invalid Date driving a Prisma query (and a 500).
    const fromDay = from ? new Date(`${from}T00:00:00.000Z`) : null;
    const toDay = to ? new Date(`${to}T23:59:59.999Z`) : null;
    if ((from && Number.isNaN(fromDay!.getTime())) || (to && Number.isNaN(toDay!.getTime()))) {
      return new Response('Invalid date range.', { status: 400 });
    }
    const createdAt: Record<string, Date> = {};
    if (from && fromDay) createdAt.gte = fromDay;
    if (to && toDay) createdAt.lte = toDay;
    where.createdAt = createdAt;
  }

  const bookings = await prisma.booking.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 10_000,
    select: {
      bookingReference: true,
      customerName: true,
      customerEmail: true,
      status: true,
      currency: true,
      totalMinor: true,
      createdAt: true,
      event: { select: { title: true, slug: true } },
    },
  });

  /**
   * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR leading
   * cells). The prefix is applied to the RAW value BEFORE quoting: quoting
   * first would make `=HYPERLINK("http://x","y")` start with `"` and slip
   * past a check run against the quoted form, while spreadsheets still
   * evaluate quoted cells as formulas.
   */
  function escapeCsv(v: unknown): string {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  const header = ['reference', 'event', 'customer', 'email', 'status', 'currency', 'total', 'created_at'];
  const rows = bookings.map((b) => [
    b.bookingReference,
    b.event.title,
    b.customerName,
    b.customerEmail,
    b.status,
    b.currency,
    formatMinor(b.totalMinor, b.currency),
    b.createdAt.toISOString(),
  ]);

  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="localloop-bookings.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
