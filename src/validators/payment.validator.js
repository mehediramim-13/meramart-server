import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";
import { ALL_PAYMENT_METHODS, ALL_PAYMENT_STATUSES } from "../utils/constants.js";

export const createCheckoutSessionSchema = {
  body: z.object({
    orderId: objectIdSchema,
  }),
};

export const sessionIdParamSchema = {
  params: z.object({
    sessionId: z.string().trim().min(5, "Invalid Stripe session ID"),
  }),
};

export const adminTransactionsQuerySchema = {
  query: z.object({
    status: z.enum(ALL_PAYMENT_STATUSES).optional(),
    paymentMethod: z.enum(ALL_PAYMENT_METHODS).optional(),
    store: objectIdSchema.optional(),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};
