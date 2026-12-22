import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";

export const addCartItemSchema = {
  body: z.object({
    productId: objectIdSchema,
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(99).default(1),
    replaceStore: z.boolean().optional().default(false),
  }),
};

export const updateCartItemSchema = {
  params: z.object({ productId: objectIdSchema }),
  body: z.object({
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(99),
  }),
};

export const removeCartItemSchema = {
  params: z.object({ productId: objectIdSchema }),
};
