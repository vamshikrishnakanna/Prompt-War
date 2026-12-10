import { z } from 'zod';

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  ALLOWED_ORIGIN: z.string().optional(),
  GOOGLE_CLOUD_PROJECT: z.string().default('demo-project'),
  GOOGLE_CLOUD_LOCATION: z.string().default('global'),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  GOOGLE_MAPS_SERVER_API_KEY: z.string().default(''),
  FIREBASE_PROJECT_ID: z.string().default('demo-project'),
  USE_IN_MEMORY_FAKES: z
    .string()
    .optional()
    .transform((val) => val !== 'false'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(): AppEnv {
  return EnvSchema.parse(process.env);
}
