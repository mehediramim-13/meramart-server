import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";
import { ALL_COUPON_TYPES, COUPON_TYPE } from "../utils/constants.js";

export const createCouponSchema = {
  body: z
    .object({
      code: z
        .string()
        .trim()
        .min(3, "Coupon code must be at least 3 characters")
        .max(40)
        .transform((v) => v.toUpperCase()),
      type: z.enum(ALL_COUPON_TYPES),
      value: z.coerce.number().positive("Coupon value must be positive"),
      minOrderAmount: z.coerce.number().min(0).optional().default(0),
      maxDiscount: z.coerce.number().positive().nullable().optional().default(null),
      expiry: z.coerce.date(),
      usageLimit: z.coerce.number().int().min(1, "Usage limit must be at least 1"),
      isActive: z.boolean().optional().default(true),
    })
    .refine((d) => d.type !== COUPON_TYPE.PERCENTAGE || d.value <= 100, {
      message: "Percentage coupon value cannot exceed 100",
      path: ["value"],
    })
    .refine((d) => d.expiry > new Date(), {
      message: "Coupon expiry date must be in the future",
      path: ["expiry"],
    }),
};

export const updateCouponSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      code: z
        .string()
        .trim()
        .min(3)
        .max(40)
        .transform((v) => v.toUpperCase())
        .optional(),
      type: z.enum(ALL_COUPON_TYPES).optional(),
      value: z.coerce.number().positive().optional(),
      minOrderAmount: z.coerce.number().min(0).optional(),
      maxDiscount: z.coerce.number().positive().nullable().optional(),
      expiry: z.coerce.date().optional(),
      usageLimit: z.coerce.number().int().min(1).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: "At least one field must be provided to update the coupon",
    }),
};

export const couponIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

export const validateCouponSchema = {
  body: z.object({
    code: z
      .string()
      .trim()
      .min(1, "Coupon code is required")
      .max(40)
      .transform((v) => v.toUpperCase()),
    subtotal: z.coerce.number().min(0).optional(),
  }),
};
