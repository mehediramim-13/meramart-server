import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  createCheckoutSessionSchema,
  sessionIdParamSchema,
} from "../validators/payment.validator.js";
import * as paymentController from "../controllers/payment.controller.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/checkout-session",
  requireRole(ROLES.CUSTOMER),
  validate(createCheckoutSessionSchema),
  paymentController.createCheckoutSession
);

router.get(
  "/session/:sessionId",
  validate(sessionIdParamSchema),
  paymentController.getSessionStatus
);

export default router;
