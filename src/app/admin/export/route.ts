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
    const createdAt: Record<string, Date> = {};
    if (from) createdAt.gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      end.toISOString();
      createdAt.lte = end;
    }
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

  function escapeCsv(v: unknown): string {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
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
