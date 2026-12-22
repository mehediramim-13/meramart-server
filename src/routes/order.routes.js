import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  createOrderSchema,
  myOrdersQuerySchema,
  orderIdParamSchema,
  cancelOrderSchema,
} from "../validators/order.validator.js";
import * as orderController from "../controllers/order.controller.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/",
  requireRole(ROLES.CUSTOMER),
  validate(createOrderSchema),
  orderController.createOrder
);
router.get(
  "/my",
  requireRole(ROLES.CUSTOMER),
  validate(myOrdersQuerySchema),
  orderController.getMyOrders
);
router.get("/:id", validate(orderIdParamSchema), orderController.getOrderById);
router.patch(
  "/:id/cancel",
  requireRole(ROLES.CUSTOMER),
  validate(cancelOrderSchema),
  orderController.cancelOrder
);

export default router;
