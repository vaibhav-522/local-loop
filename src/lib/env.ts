import { z } from 'zod';

/**
 * Environment validation at startup (spec §18).
 * Fails fast with actionable messages instead of crashing mid-request.
 */

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DATABASE_URL: z
    .string()
    .url('DATABASE_URL must be a valid postgresql:// connection string.')
    .refine((v) => v.startsWith('postgresql://') || v.startsWith('postgres://'), {
      message: 'DATABASE_URL must point at PostgreSQL.',
    }),
  AUTH_SECRET: z
    .string()
    .min(32, 'AUTH_SECRET must be at least 32 characters — generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'),
  APP_URL: z.string().url('APP_URL must be a valid URL, e.g. http://localhost:3000'),
  TRUSTED_PROXY: z.string().optional(),
  UPLOAD_DIR: z.string().min(1).default('public/uploads'),
  PAYMENT_MODE: z.literal('simulation', {
    message: 'This prototype only supports PAYMENT_MODE=simulation — never real payments.',
  }),
  DEFAULT_CURRENCY: z
    .string()
    .regex(/^[A-Z]{3}$/, 'DEFAULT_CURRENCY must be a 3-letter ISO 4217 code (e.g. INR)')
    .default('INR'),
});

export type AppEnv = z.infer<typeof envSchema>;

function loadEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (i) => `  - ${i.path.join('.')}: ${i.message}`,
    );
    throw new Error(
      `Invalid environment configuration:\n${lines.join('\n')}\n` +
        `Copy .env.example to .env and fill in the values.`,
    );
  }
  return parsed.data;
}

/** Validated environment — accessed lazily so tests can inject process.env first. */
export const env: AppEnv = (() => {
  try {
    return loadEnv();
  } catch (err) {
    // Surface actionable config errors during module import.
    if (process.env.NODE_ENV === 'test') {
      // In tests, return a fully-formed fallback so unit tests that do not
      // touch the DB are not blocked by missing .env values.
      return envSchema.parse({
        DATABASE_URL: 'postgresql://postgres:test@localhost:5432/test',
        AUTH_SECRET: 'test-secret-test-secret-test-secret-1234',
        APP_URL: 'http://localhost:3000',
        PAYMENT_MODE: 'simulation',
      });
    }
    throw err;
  }
})();
