import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { validateCouponSchema } from "../validators/coupon.validator.js";
import * as couponController from "../controllers/coupon.controller.js";

const router = Router();

router.post(
  "/validate",
  requireAuth,
  validate(validateCouponSchema),
  couponController.validateCoupon
);

export default router;
