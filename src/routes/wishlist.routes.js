import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  addWishlistSchema,
  removeWishlistSchema,
} from "../validators/wishlist.validator.js";
import * as wishlistController from "../controllers/wishlist.controller.js";

const router = Router();

router.use(requireAuth, requireRole(ROLES.CUSTOMER));

router.get("/", wishlistController.getWishlist);
router.post("/", validate(addWishlistSchema), wishlistController.addToWishlist);
router.delete(
  "/:productId",
  validate(removeWishlistSchema),
  wishlistController.removeFromWishlist
);

export default router;
