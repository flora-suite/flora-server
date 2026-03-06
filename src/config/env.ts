import { z } from "zod";

const envSchema = z.object({
  // Server
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  // Database
  DATABASE_URL: z.string().url(),

  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  // CORS
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:8080")
    .transform((val) => val.split(",")),

  // Server URL (for generating download URLs)
  SERVER_URL: z.string().url().default("http://localhost:3000"),

  // Frontend URL (for device registration links)
  FRONTEND_URL: z.string().url().default("http://localhost:8080"),

  // Logging
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // S3 Storage (optional - uses local storage if not configured)
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("flora-recordings"),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  // Upload settings
  UPLOAD_CHUNK_SIZE: z.coerce.number().default(10 * 1024 * 1024), // 10MB
  UPLOAD_MAX_CONCURRENT: z.coerce.number().default(2),
  UPLOAD_MAX_FILE_SIZE: z.coerce.number().default(10 * 1024 * 1024 * 1024), // 10GB
  UPLOAD_SESSION_EXPIRY_HOURS: z.coerce.number().default(24),

  // Device registration settings
  DEVICE_REGISTRATION_EXPIRY_MINUTES: z.coerce.number().default(15),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("Invalid environment variables:");
    console.error(result.error.format());
    process.exit(1);
  }

  return result.data;
}

export const env = parseEnv();
