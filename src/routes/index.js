import { Router } from "express";
import { sendSuccess } from "../utils/apiResponse.js";

const router = Router();

router.get("/health", (_req, res) => {
  return sendSuccess(res, {
    data: {
      status: "ok",
      service: "MeraMart API",
      timestamp: new Date().toISOString(),
    },
    meta: null,
  });
});

export default router;
