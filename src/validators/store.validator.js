import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";

const contactSchema = z.object({
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional().default(""),
});

export const createStoreSchema = {
  body: z.object({
    name: z.string().trim().min(2, "Store name must be at least 2 characters").max(120),
    address: z.string().trim().min(5, "Address is required").max(300),
    contact: contactSchema,
    manager: objectIdSchema.nullable().optional().default(null),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateStoreSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      address: z.string().trim().min(5).max(300).optional(),
      contact: contactSchema.partial().optional(),
      manager: objectIdSchema.nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided to update the store",
    }),
};

export const storeIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};
