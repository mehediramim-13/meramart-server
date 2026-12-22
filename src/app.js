import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { env } from "./config/env.js";
import { betterAuthExpressHandler } from "./config/auth.js";
import { stripeWebhook } from "./controllers/payment.controller.js";
import { apiLimiter } from "./middleware/rateLimit.middleware.js";
import { notFoundHandler, errorHandler } from "./middleware/error.middleware.js";
import apiRouter from "./routes/index.js";

const app = express();

// Required behind Vercel / reverse proxies for secure cookies and accurate rate-limit IPs
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// Strict CORS for CLIENT_URL only, with credentials for Better Auth cookies
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origin === env.CLIENT_URL) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);

if (!env.isProduction) {
  app.use(morgan("dev"));
}

// Stripe webhook MUST receive raw body BEFORE express.json() for signature verification
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook
);

// Better Auth handler MUST be mounted BEFORE express.json() (Express 5 wildcard: *splat)
app.all("/api/auth/*splat", betterAuthExpressHandler);

// Body parsers for all other routes
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Rate limit API endpoints
app.use("/api", apiLimiter);

// API routes
app.use("/api", apiRouter);

// JSON 404 & central error handler
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
