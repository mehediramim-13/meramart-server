import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";
import { ALL_ROLES } from "../utils/constants.js";

export const adminUsersQuerySchema = {
  query: z.object({
    role: z.enum(ALL_ROLES).optional(),
    isActive: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const updateUserStatusSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    isActive: z.boolean(),
  }),
};
