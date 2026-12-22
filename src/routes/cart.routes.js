import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  addCartItemSchema,
  updateCartItemSchema,
  removeCartItemSchema,
} from "../validators/cart.validator.js";
import * as cartController from "../controllers/cart.controller.js";

const router = Router();

router.use(requireAuth, requireRole(ROLES.CUSTOMER));

router.get("/", cartController.getCart);
router.delete("/", cartController.clearCart);
router.post("/items", validate(addCartItemSchema), cartController.addItem);
router.patch(
  "/items/:productId",
  validate(updateCartItemSchema),
  cartController.updateItem
);
router.delete(
  "/items/:productId",
  validate(removeCartItemSchema),
  cartController.removeItem
);

export default router;
