import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_JWT_SECRET: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  DATA_ENCRYPTION_KEY: z.string().optional().default(''),
  ALLOW_DEMO_PASSWORD_RESET: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v.toLowerCase() === 'true'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  REDIS_URL: z.string().optional().default(''),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(20).default(5),
  DEFAULT_MATCH_RADIUS_KM: z.coerce.number().min(1).max(200).default(15),
});

export function loadEnv(overrides = {}) {
  const parsed = envSchema.parse({ ...process.env, ...overrides });

  const isPlaceholder = (val) =>
    !val ||
    val.includes('your-project-ref') ||
    val.includes('your-supabase-') ||
    val.includes('replace-with-');

  const supabaseConfigured =
    !isPlaceholder(parsed.SUPABASE_URL) &&
    !isPlaceholder(parsed.SUPABASE_ANON_KEY) &&
    !isPlaceholder(parsed.SUPABASE_SERVICE_ROLE_KEY);

  if (parsed.NODE_ENV === 'production' && isPlaceholder(parsed.JWT_SECRET)) {
    throw new Error('JWT_SECRET must be configured with a strong secret in production.');
  }

  const effectiveJwtSecret = !isPlaceholder(parsed.JWT_SECRET)
    ? parsed.JWT_SECRET
    : 'findmate-dev-ephemeral-jwt-secret-change-me';

  return {
    ...parsed,
    effectiveJwtSecret,
    usingDevJwtSecret: isPlaceholder(parsed.JWT_SECRET),
    supabaseConfigured,
    geminiConfigured: !isPlaceholder(parsed.GEMINI_API_KEY),
    redisConfigured: !isPlaceholder(parsed.REDIS_URL),
    demoPasswordResetEnabled: parsed.NODE_ENV !== 'production' && parsed.ALLOW_DEMO_PASSWORD_RESET,
  };
}

export const env = loadEnv();
