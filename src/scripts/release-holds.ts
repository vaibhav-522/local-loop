/**
 * Standalone entry point for the expired-hold sweeper.
 *
 *   npm run release:holds
 *
 * Schedule it (the in-app hold is a timer, not a timer that actually fires —
 * this sweep is what gives expired checkouts back to inventory):
 *
 *   # crontab / GitHub Actions schedule / Railway cron job
 *   * * * * * cd /path/to/local-loop && npm run release:holds
 *
 * Every run is idempotent: only PENDING/AWAITING_PAYMENT holds past their
 * expiresAt are released, and each release is a conditional update.
 */
import { releaseExpiredHolds } from '@/modules/bookings/release-expired-holds';

async function main(): Promise<void> {
  const { released } = await releaseExpiredHolds();
  console.log(`[release:holds] released ${released} expired hold(s)`);
  // Prisma keeps the pool open — exit explicitly so cron runs terminate.
  process.exit(released >= 0 ? 0 : 1);
}

main().catch((err: unknown) => {
  console.error('[release:holds] failed:', err);
  process.exit(1);
});
