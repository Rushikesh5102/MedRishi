import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_OWNER_URL: z.string().optional(),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  PLATFORM_JWT_ACCESS_SECRET: z.string().min(32, 'PLATFORM_JWT_ACCESS_SECRET must be >= 32 chars'),
  PLATFORM_JWT_REFRESH_SECRET: z.string().min(32, 'PLATFORM_JWT_REFRESH_SECRET must be >= 32 chars'),
  TENANT_JWT_ACCESS_SECRET: z.string().min(32, 'TENANT_JWT_ACCESS_SECRET must be >= 32 chars'),
  TENANT_JWT_REFRESH_SECRET: z.string().min(32, 'TENANT_JWT_REFRESH_SECRET must be >= 32 chars'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  FIELD_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'FIELD_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),
  AUTH_MAX_FAILED_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  AUTH_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  AI_PROVIDER: z.enum(['DETERMINISTIC_LOCAL', 'OPENAI', 'ANTHROPIC', 'GEMINI', 'LOCAL_VLLM']).default('DETERMINISTIC_LOCAL'),
  AI_MODEL: z.string().trim().optional(),
  AI_BASE_URL: z.string().trim().optional(),
  OPENAI_API_KEY: z.string().trim().optional(),
  ANTHROPIC_API_KEY: z.string().trim().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
});

export type AppEnvConfig = z.infer<typeof envSchema>;

export function parseEnvConfig(env: NodeJS.ProcessEnv = process.env): AppEnvConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const cfg = result.data;
  if (
    cfg.PLATFORM_JWT_ACCESS_SECRET === cfg.TENANT_JWT_ACCESS_SECRET ||
    cfg.PLATFORM_JWT_REFRESH_SECRET === cfg.TENANT_JWT_REFRESH_SECRET
  ) {
    throw new Error('Security violation: Platform and Tenant JWT signing secrets must be distinct.');
  }
  return cfg;
}
