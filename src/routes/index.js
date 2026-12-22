import { Router } from "express";
import { getDbStatus } from "../config/db.js";
import { ensureDB } from "../middleware/db.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import userRoutes from "./user.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  return sendSuccess(res, {
    data: {
      status: "ok",
      service: "MeraMart API",
      database: getDbStatus(),
      timestamp: new Date().toISOString(),
    },
    meta: null,
  });
});

// Ensure MongoDB connection is active for all database-backed routes (serverless-safe)
router.use(ensureDB);

router.use("/users", userRoutes);

export default router;
