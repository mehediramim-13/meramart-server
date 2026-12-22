import { ZodError } from "zod";
import { env } from "../config/env.js";
import { sendError } from "../utils/apiResponse.js";

export function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    errors: null,
  });
}

export function errorHandler(err, _req, res, _next) {
  if (res.headersSent) {
    return;
  }

  // Operational AppError
  if (err?.isOperational) {
    return sendError(res, {
      statusCode: err.statusCode || 500,
      message: err.message,
      errors: err.errors ?? null,
    });
  }

  // Zod validation error
  if (err instanceof ZodError) {
    const formatted = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    return sendError(res, {
      statusCode: 400,
      message: "Validation failed",
      errors: formatted,
    });
  }

  // Mongoose invalid ObjectId
  if (err?.name === "CastError") {
    return sendError(res, {
      statusCode: 400,
      message: `Invalid ${err.path}: ${err.value}`,
      errors: [{ field: err.path, message: "Invalid identifier format" }],
    });
  }

  // Mongoose schema validation error
  if (err?.name === "ValidationError") {
    const formatted = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, {
      statusCode: 400,
      message: "Database validation failed",
      errors: formatted,
    });
  }

  // MongoDB duplicate key error
  if (err?.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    const fieldName = fields[0] || "field";
    return sendError(res, {
      statusCode: 409,
      message: `Duplicate value for ${fieldName}`,
      errors: fields.map((f) => ({
        field: f,
        message: `${f} already exists`,
      })),
    });
  }

  // Multer file upload errors
  if (err?.name === "MulterError") {
    return sendError(res, {
      statusCode: 400,
      message: err.message || "File upload error",
      errors: [{ field: err.field || "file", message: err.message }],
    });
  }

  // Malformed JSON body
  if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400)) {
    return sendError(res, {
      statusCode: 400,
      message: "Invalid JSON payload",
      errors: null,
    });
  }

  // CORS rejection
  if (err?.message === "Not allowed by CORS") {
    return sendError(res, {
      statusCode: 403,
      message: "CORS policy violation: origin not allowed",
      errors: null,
    });
  }

  console.error("Unhandled error:", err);

  return sendError(res, {
    statusCode: err?.statusCode || 500,
    message: env.isProduction ? "Internal server error" : err?.message || "Internal server error",
    errors: env.isProduction ? null : { stack: err?.stack },
  });
}
