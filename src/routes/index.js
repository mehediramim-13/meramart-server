import { Router } from "express";
import { getDbStatus } from "../config/db.js";
import { sendSuccess } from "../utils/apiResponse.js";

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

export default router;
