import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";

export const productReviewsQuerySchema = {
  params: z.object({ id: objectIdSchema }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};

export const createReviewSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    rating: z.coerce
      .number()
      .int("Rating must be an integer between 1 and 5")
      .min(1)
      .max(5),
    comment: z.string().trim().max(1000).optional().default(""),
  }),
};
