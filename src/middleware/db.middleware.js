import { connectDB } from "../config/db.js";

export async function ensureDB(_req, _res, next) {
  try {
    await connectDB();
    return next();
  } catch (err) {
    return next(err);
  }
}
