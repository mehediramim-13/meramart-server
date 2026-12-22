import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";

export const addWishlistSchema = {
  body: z.object({
    productId: objectIdSchema,
  }),
};

export const removeWishlistSchema = {
  params: z.object({
    productId: objectIdSchema,
  }),
};
