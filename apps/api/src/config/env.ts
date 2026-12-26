import path from 'node:path';
import { z } from 'zod';

for (const candidate of [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
]) {
  try {
    process.loadEnvFile?.(candidate);
  } catch {
    // Ignore missing .env file
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().optional(),
  API_PORT: z.coerce.number().int().positive().optional(),
  API_HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z
    .string()
    .default('postgresql://gso_user:gso_password@localhost:5432/giftsolutiononline?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:8081'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(30),
  STORAGE_PROVIDER: z.enum(['cloudinary', 's3']).default('cloudinary'),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  RAZORPAY_KEY_ID: z.string().default(''),
  RAZORPAY_KEY_SECRET: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('dev-razorpay-webhook-secret'),
  CASHFREE_APP_ID: z.string().default(''),
  CASHFREE_SECRET_KEY: z.string().default(''),
  CASHFREE_WEBHOOK_SECRET: z.string().default('dev-cashfree-webhook-secret'),
  SHIPROCKET_WEBHOOK_TOKEN: z.string().default('dev-shiprocket-token'),
  UPI_VPA: z.string().default('giftsolutiononline@upi'),
  WHATSAPP_PHONE_NUMBER_ID: z.string().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().default(''),
  SMS_API_KEY: z.string().default(''),
  SMS_SENDER_ID: z.string().default('GSOLIN'),
  STOREFRONT_URL: z.string().default('http://localhost:3000'),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default('GiftSolutionsOnline <no-reply@giftsolutiononline.com>'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const fieldErrors = parsed.error.flatten().fieldErrors;
  console.error('Invalid environment configuration:', fieldErrors);
  throw new Error(`Invalid environment configuration: ${JSON.stringify(fieldErrors)}`);
}

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = parsed.data.DATABASE_URL;
}

export const env = {
  ...parsed.data,
  API_PORT: parsed.data.API_PORT ?? parsed.data.PORT ?? 4000,
  corsOrigins: parsed.data.CORS_ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};
