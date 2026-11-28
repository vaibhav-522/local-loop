import { defineConfig } from 'prisma/config';
import path from 'node:path';

// Prisma CLI does not auto-load .env (v7) — load it ourselves, no extra deps.
try {
  process.loadEnvFile();
} catch {
  // .env may not exist yet; commands will fail with an actionable error.
}

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://postgres:LocalLoopDev123@localhost:5432/localloop?schema=public',
  },
  migrations: {
    path: path.join('prisma', 'migrations'),
    seed: 'tsx prisma/seed.ts',
  },
});
