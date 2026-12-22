import { z } from "zod";

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, "Name must be at least 2 characters").max(120).optional(),
      phone: z.string().trim().max(30).optional(),
      address: z.string().trim().max(300).optional(),
      image: z.string().trim().url("Image must be a valid URL").or(z.literal("")).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one profile field must be provided",
    }),
};
