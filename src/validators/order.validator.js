import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";
import { ALL_ORDER_STATUSES, ALL_PAYMENT_METHODS } from "../utils/constants.js";

export const createOrderSchema = {
  body: z.object({
    deliveryInfo: z.object({
      fullName: z.string().trim().min(2, "Full name is required").max(120),
      phone: z.string().trim().min(6, "Phone number is required").max(30),
      address: z.string().trim().min(5, "Delivery address is required").max(300),
      city: z.string().trim().max(80).optional().default("Dhaka"),
      area: z.string().trim().max(100).optional().default(""),
      notes: z.string().trim().max(500).optional().default(""),
    }),
    paymentMethod: z.enum(ALL_PAYMENT_METHODS),
    couponCode: z.string().trim().max(40).optional().nullable(),
  }),
};

export const myOrdersQuerySchema = {
  query: z.object({
    status: z.enum(ALL_ORDER_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const orderIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

export const cancelOrderSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      reason: z.string().trim().max(300).optional().default("Cancelled by customer"),
    })
    .optional()
    .default({ reason: "Cancelled by customer" }),
};

export const managerOrdersQuerySchema = {
  query: z.object({
    status: z.enum(ALL_ORDER_STATUSES).optional(),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const updateOrderStatusSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    orderStatus: z.enum(ALL_ORDER_STATUSES),
    note: z.string().trim().max(300).optional().default(""),
  }),
};
