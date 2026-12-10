import crypto from 'node:crypto';
import { z } from 'zod';

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  ALLOWED_ORIGIN: z.string().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.8-flash'),
  SESSION_SECRET: z.string().min(16).optional(),
  OPEN_METEO_BASE_URL: z.url().default('https://api.open-meteo.com/v1'),
  USE_IN_MEMORY_FAKES: z
    .string()
    .optional()
    .transform((val) => val === 'true'),
});

export interface AppEnv {
  PORT: number;
  NODE_ENV: 'development' | 'test' | 'production';
  ALLOWED_ORIGIN?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL: string;
  SESSION_SECRET: string;
  OPEN_METEO_BASE_URL: string;
  USE_IN_MEMORY_FAKES: boolean;
}

const fallbackSecret = crypto.randomBytes(32).toString('hex');

export function loadEnv(): AppEnv {
  const parsed = EnvSchema.parse(process.env);
  const useFakes = parsed.NODE_ENV === 'test' || parsed.USE_IN_MEMORY_FAKES;
  return {
    PORT: parsed.PORT,
    NODE_ENV: parsed.NODE_ENV,
    ALLOWED_ORIGIN: parsed.ALLOWED_ORIGIN,
    GEMINI_API_KEY: parsed.GEMINI_API_KEY,
    GEMINI_MODEL: parsed.GEMINI_MODEL,
    SESSION_SECRET: parsed.SESSION_SECRET ?? fallbackSecret,
    OPEN_METEO_BASE_URL: parsed.OPEN_METEO_BASE_URL,
    USE_IN_MEMORY_FAKES: useFakes,
  };
}
