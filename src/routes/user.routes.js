import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import { updateProfileSchema } from "../validators/user.validator.js";
import * as userController from "../controllers/user.controller.js";

const router = Router();

router.get("/profile", requireAuth, userController.getProfile);
router.patch(
  "/profile",
  requireAuth,
  validate(updateProfileSchema),
  userController.updateProfile
);
router.get(
  "/overview",
  requireAuth,
  requireRole(ROLES.CUSTOMER),
  userController.getCustomerOverview
);

export default router;
