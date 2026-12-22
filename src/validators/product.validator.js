import { z } from "zod";
import { objectIdSchema } from "../middleware/validate.middleware.js";

const booleanQuery = z
  .enum(["true", "false"])
  .transform((v) => v === "true")
  .optional();

export const createProductSchema = {
  body: z
    .object({
      category: objectIdSchema,
      name: z.string().trim().min(2, "Product name is required").max(160),
      description: z.string().trim().min(5, "Description is required").max(2000),
      image: z.string().trim().url("Product image must be a valid URL"),
      unit: z.string().trim().min(1, "Unit is required (e.g. '1 kg', '500 ml')").max(40),
      price: z.coerce.number().positive("Price must be greater than 0"),
      discountPrice: z.coerce.number().positive().nullable().optional().default(null),
      stock: z.coerce.number().int().min(0, "Stock cannot be negative").default(0),
      isFeatured: z.boolean().optional().default(false),
      isActive: z.boolean().optional().default(true),
    })
    .refine(
      (data) =>
        data.discountPrice === null ||
        data.discountPrice === undefined ||
        data.discountPrice < data.price,
      {
        message: "Discount price must be less than regular price",
        path: ["discountPrice"],
      }
    ),
};

export const updateProductSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      category: objectIdSchema.optional(),
      name: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().min(5).max(2000).optional(),
      image: z.string().trim().url().optional(),
      unit: z.string().trim().min(1).max(40).optional(),
      price: z.coerce.number().positive().optional(),
      discountPrice: z.coerce.number().positive().nullable().optional(),
      stock: z.coerce.number().int().min(0).optional(),
      isFeatured: z.boolean().optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided to update the product",
    }),
};

export const productIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

export const managerProductsQuerySchema = {
  query: z.object({
    search: z.string().trim().optional(),
    category: objectIdSchema.optional(),
    inStock: booleanQuery,
    featured: booleanQuery,
    isActive: booleanQuery,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const featuredProductsQuerySchema = {
  query: z.object({
    limit: z.coerce.number().int().min(1).max(24).default(8),
  }),
};

export const publicProductsQuerySchema = {
  query: z
    .object({
      search: z.string().trim().optional(),
      category: z.string().trim().optional(),
      store: z.string().trim().optional(),
      minPrice: z.coerce.number().min(0).optional(),
      maxPrice: z.coerce.number().min(0).optional(),
      inStock: booleanQuery,
      discounted: booleanQuery,
      featured: booleanQuery,
      sort: z
        .enum([
          "newest",
          "oldest",
          "price_asc",
          "price_desc",
          "rating",
          "discount",
          "name_asc",
          "name_desc",
        ])
        .default("newest"),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(12),
    })
    .refine(
      (q) =>
        q.minPrice === undefined ||
        q.maxPrice === undefined ||
        q.minPrice <= q.maxPrice,
      {
        message: "minPrice cannot be greater than maxPrice",
        path: ["minPrice"],
      }
    ),
};
