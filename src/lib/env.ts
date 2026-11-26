import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z.string().min(1).optional(),
  AUTH_URL: z.string().url().optional(),
  QR_TOKEN_SECRET: z.string().min(1).optional(),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("absensi-attachments"),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().default("true"),
  SCHOOL_TIMEZONE: z.string().default("Asia/Jakarta"),
});

export type AppEnv = z.infer<typeof envSchema>;

/** Parse and validate server environment variables. */
export function getServerEnv(): AppEnv {
  return envSchema.parse(process.env);
}
