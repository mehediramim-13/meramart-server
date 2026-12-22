import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { updateProfileSchema } from "../validators/user.validator.js";
import * as userController from "../controllers/user.controller.js";

const router = Router();

router.patch(
  "/profile",
  requireAuth,
  validate(updateProfileSchema),
  userController.updateProfile
);

export default router;
