export function sendSuccess(res, { data = null, meta = null, statusCode = 200 } = {}) {
  return res.status(statusCode).json({
    success: true,
    data,
    meta,
  });
}

export function sendError(res, { message = "Internal server error", errors = null, statusCode = 500 } = {}) {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
}
