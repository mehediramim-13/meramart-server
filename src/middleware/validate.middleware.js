import { z } from "zod";
import { AppError } from "../utils/appError.js";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

export function validate(schemas = {}) {
  return (req, _res, next) => {
    const validated = {};

    try {
      if (schemas.params) {
        validated.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        validated.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        validated.body = schemas.body.parse(req.body);
        req.body = validated.body;
      }
      req.validated = validated;
      return next();
    } catch (err) {
      if (err?.issues) {
        const formatted = err.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        }));
        return next(new AppError("Validation failed", 400, formatted));
      }
      return next(err);
    }
  };
}
