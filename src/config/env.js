import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().optional().default(""),
  BETTER_AUTH_SECRET: z.string().optional().default(""),
  BETTER_AUTH_URL: z.string().optional().default(""),
  CLIENT_URL: z.string().url().default("http://localhost:3000"),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  STRIPE_SECRET_KEY: z.string().optional().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  CLOUDINARY_URL: z.string().optional().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.issues);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  CLIENT_URL: raw.CLIENT_URL.replace(/\/+$/, ""),
  BETTER_AUTH_URL: (raw.BETTER_AUTH_URL || raw.CLIENT_URL).replace(/\/+$/, ""),
  isProduction: raw.NODE_ENV === "production",
  isDevelopment: raw.NODE_ENV === "development",
};

export function requireEnv(key) {
  const value = env[key];
  if (!value || (typeof value === "string" && value.trim() === "")) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
