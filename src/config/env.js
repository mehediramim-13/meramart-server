import "dotenv/config";
import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().optional().default(""),
    BETTER_AUTH_SECRET: z.string().optional().default(""),
    BETTER_AUTH_URL: z.string().optional().default(""),
    CLIENT_URL: z.string().url("CLIENT_URL must be a valid URL from environment variables"),
    CROSS_SITE_COOKIES: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((v) => v === "true"),
    GOOGLE_CLIENT_ID: z.string().optional().default(""),
    GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
    STRIPE_SECRET_KEY: z.string().optional().default(""),
    STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),
    GEMINI_API_KEY: z.string().optional().default(""),
    GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
    CLOUDINARY_URL: z.string().optional().default(""),
    SMTP_HOST: z.string().trim().default("smtp.gmail.com"),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_USER: z.string().trim().optional().default(""),
    SMTP_PASS: z.string().optional().default(""),
    EMAIL_FROM: z.string().trim().optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      try {
        const hostname = new URL(data.CLIENT_URL).hostname;
        if (hostname === "localhost" || hostname === "127.0.0.1") {
          ctx.addIssue({
            code: "custom",
            path: ["CLIENT_URL"],
            message: "CLIENT_URL must not point to localhost in production",
          });
        }
      } catch {
        // Already validated by z.string().url()
      }
    }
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
  EMAIL_FROM:
    raw.EMAIL_FROM ||
    (raw.SMTP_USER ? `MeraMart <${raw.SMTP_USER}>` : "MeraMart <no-reply@meramart.com>"),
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
