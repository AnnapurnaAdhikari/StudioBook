import 'dotenv/config';
import { z } from 'zod';

// A single-service deployment (API plus the built browser app) serves both from
// one origin. Render exposes that origin as RENDER_EXTERNAL_URL, so the CORS
// allow-list can default correctly without hard-coding a host name.
const defaultClientOrigin =
  process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  CLIENT_ORIGIN: z.string().default(defaultClientOrigin),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;

if (
  env.NODE_ENV === 'production' &&
  env.JWT_SECRET.startsWith('local-development-secret')
) {
  console.error('Refusing to start in production with the development JWT secret.');
  process.exit(1);
}

export const allowedOrigins = env.CLIENT_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
