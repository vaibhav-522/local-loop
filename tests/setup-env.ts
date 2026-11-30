/**
 * Vitest setup — load the local .env BEFORE any test module imports
 * `@/lib/env` or `@/lib/prisma` (both read DATABASE_URL at import time).
 * Unit tests fall back to harmless placeholders (see src/lib/env.ts);
 * integration tests need a real PostgreSQL from .env.
 */
import process from 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  process.loadEnvFile(path.join(projectRoot, '.env'));
} catch {
  // No .env — integration tests will report the missing DATABASE_URL.
}
