import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { toNodeHandler } from "better-auth/node";
import { ObjectId } from "mongodb";
import { connectDB } from "./db.js";
import { env, requireEnv } from "./env.js";
import { ROLES, SIGNUP_ALLOWED_ROLES } from "../utils/constants.js";

const globalAuthCache = globalThis.__meramartAuthCache || {
  auth: null,
  nodeHandler: null,
};

globalThis.__meramartAuthCache = globalAuthCache;

function buildAuthInstance(db, client) {
  const secret = requireEnv("BETTER_AUTH_SECRET");
  const baseURL = env.BETTER_AUTH_URL || env.CLIENT_URL;
  const trustedOrigins = Array.from(
    new Set([env.CLIENT_URL, env.BETTER_AUTH_URL].filter(Boolean))
  );

  const socialProviders = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectURI: `${env.CLIENT_URL}/api/auth/callback/google`,
    };
  }

  return betterAuth({
    secret,
    baseURL,
    basePath: "/api/auth",
    trustedOrigins,
    database: mongodbAdapter(db, { client }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      autoSignIn: false,
      async sendResetPassword({ user, url }) {
        const resendKey = process.env.RESEND_API_KEY;
        const fromAddress = process.env.EMAIL_FROM || "MeraMart <onboarding@resend.dev>";

        if (resendKey) {
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromAddress,
              to: [user.email],
              subject: "Reset your MeraMart password",
              html: `<p>Hi ${user.name || "there"},</p><p>Click the link below to reset your MeraMart password:</p><p><a href="${url}">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
            }),
          });
          if (!response.ok) {
            console.error("Failed to send password reset email:", response.status);
          }
          return;
        }

        if (!env.isProduction) {
          console.info(`[MeraMart Password Reset] ${user.email}: ${url}`);
        }
      },
    },
    socialProviders,
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: ROLES.CUSTOMER,
          input: true,
        },
        isActive: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
        },
        phone: {
          type: "string",
          required: false,
          defaultValue: "",
          input: true,
        },
        address: {
          type: "string",
          required: false,
          defaultValue: "",
          input: true,
        },
      },
    },
    advanced: {
      useSecureCookies: env.isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: env.isProduction,
        sameSite: env.isProduction && env.CROSS_SITE_COOKIES ? "none" : "lax",
        path: "/",
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const body = ctx.body || {};

          // Enforce 1 uppercase and 1 lowercase letter on sign-up ONLY
          const password = typeof body.password === "string" ? body.password : "";
          if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
            throw new APIError("BAD_REQUEST", {
              message:
                "Password must contain at least one uppercase letter and one lowercase letter.",
            });
          }

          // Allow only customer or manager on sign-up, never admin
          const requestedRole = body.role ?? ROLES.CUSTOMER;
          if (!SIGNUP_ALLOWED_ROLES.includes(requestedRole)) {
            throw new APIError("BAD_REQUEST", {
              message:
                "Invalid role. Public registration only allows 'customer' or 'manager'.",
            });
          }

          return {
            context: {
              ...ctx,
              body: {
                ...body,
                role: requestedRole,
              },
            },
          };
        }

        // Prevent role or account status escalation through Better Auth's built-in /update-user endpoint
        if (ctx.path === "/update-user") {
          const body = ctx.body || {};
          if (Object.prototype.hasOwnProperty.call(body, "role") || Object.prototype.hasOwnProperty.call(body, "isActive")) {
            throw new APIError("FORBIDDEN", {
              message: "Role and account status cannot be modified via profile update.",
            });
          }
        }

        // Enforce uppercase + lowercase rule on password reset as well
        if (ctx.path === "/reset-password") {
          const newPassword = typeof ctx.body?.newPassword === "string" ? ctx.body.newPassword : "";
          if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword)) {
            throw new APIError("BAD_REQUEST", {
              message:
                "New password must contain at least one uppercase letter and one lowercase letter.",
            });
          }
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            // Google OAuth and any non-email sign-ups default to customer; never allow admin on creation
            const isEmailSignUp = ctx?.path === "/sign-up/email";
            const safeRole =
              isEmailSignUp && SIGNUP_ALLOWED_ROLES.includes(user.role)
                ? user.role
                : ROLES.CUSTOMER;

            return {
              data: {
                ...user,
                role: safeRole,
                isActive: true,
                phone: typeof user.phone === "string" ? user.phone : "",
                address: typeof user.address === "string" ? user.address : "",
              },
            };
          },
        },
        update: {
          before: async (user, ctx) => {
            // Defense-in-depth: never let /update-user mutate role or isActive
            if (ctx?.path === "/update-user") {
              const sanitized = { ...user };
              delete sanitized.role;
              delete sanitized.isActive;
              return { data: sanitized };
            }
            return { data: user };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            // Block deactivated accounts from creating a new session (email or Google sign-in)
            const userId = session.userId;
            if (userId) {
              const query = ObjectId.isValid(userId)
                ? { $or: [{ _id: new ObjectId(userId) }, { id: userId }] }
                : { id: userId };
              const userDoc = await db
                .collection("user")
                .findOne(query, { projection: { isActive: 1 } });

              if (userDoc && userDoc.isActive === false) {
                throw new APIError("FORBIDDEN", {
                  message: "Your account has been deactivated. Please contact support.",
                });
              }
            }
          },
        },
      },
    },
  });
}

export async function getAuth() {
  if (globalAuthCache.auth) {
    return globalAuthCache.auth;
  }

  const { db, client } = await connectDB();
  globalAuthCache.auth = buildAuthInstance(db, client);
  globalAuthCache.nodeHandler = toNodeHandler(globalAuthCache.auth);
  return globalAuthCache.auth;
}

export async function betterAuthExpressHandler(req, res, next) {
  try {
    await getAuth();
    return globalAuthCache.nodeHandler(req, res);
  } catch (err) {
    return next(err);
  }
}
