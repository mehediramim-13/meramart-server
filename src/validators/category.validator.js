import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";

export const createCategorySchema = {
  body: z.object({
    name: z.string().trim().min(2, "Category name is required").max(80),
    description: z.string().trim().max(500).optional().default(""),
    image: z.string().trim().url("Image must be a valid URL").or(z.literal("")).optional().default(""),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateCategorySchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      description: z.string().trim().max(500).optional(),
      image: z.string().trim().url("Image must be a valid URL").or(z.literal("")).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided to update the category",
    }),
};

export const categoryIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};
