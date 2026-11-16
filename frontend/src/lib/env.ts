import { z } from 'zod';

const envSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().default('Amar School'),
  NEXT_PUBLIC_APP_NAME_BN: z.string().default('আমার স্কুল'),
  NEXT_PUBLIC_API_BASE_URL: z.string().url().default('http://localhost:8000/api/v1'),
  NEXT_PUBLIC_API_TIMEOUT_MS: z.coerce.number().default(15000),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(['bn', 'en']).default('bn'),
  NEXT_PUBLIC_SUPPORTED_LOCALES: z.string().default('bn,en'),
  NEXT_PUBLIC_ENABLE_MOCK_FIXTURES: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export const env = envSchema.parse({
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_APP_NAME_BN: process.env.NEXT_PUBLIC_APP_NAME_BN,
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_API_TIMEOUT_MS: process.env.NEXT_PUBLIC_API_TIMEOUT_MS,
  NEXT_PUBLIC_DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
  NEXT_PUBLIC_SUPPORTED_LOCALES: process.env.NEXT_PUBLIC_SUPPORTED_LOCALES,
  NEXT_PUBLIC_ENABLE_MOCK_FIXTURES: process.env.NEXT_PUBLIC_ENABLE_MOCK_FIXTURES,
  NODE_ENV: process.env.NODE_ENV,
});
