import { Router } from "express";
import {
  requireAuth,
  requireRole,
  attachManagerStore,
} from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  createProductSchema,
  updateProductSchema,
  productIdParamSchema,
  managerProductsQuerySchema,
} from "../validators/product.validator.js";
import {
  managerOrdersQuerySchema,
  updateOrderStatusSchema,
} from "../validators/order.validator.js";
import * as managerController from "../controllers/manager.controller.js";

const router = Router();

// Every manager route verifies authentication, manager role, and resolves the manager's assigned store from DB
router.use(requireAuth, requireRole(ROLES.MANAGER), attachManagerStore);

// Overview Analytics
router.get("/overview", managerController.getManagerOverview);

// Products
router.get(
  "/products",
  validate(managerProductsQuerySchema),
  managerController.getManagerProducts
);
router.post(
  "/products",
  validate(createProductSchema),
  managerController.createManagerProduct
);
router.patch(
  "/products/:id",
  validate(updateProductSchema),
  managerController.updateManagerProduct
);
router.delete(
  "/products/:id",
  validate(productIdParamSchema),
  managerController.deleteManagerProduct
);

// Orders
router.get(
  "/orders",
  validate(managerOrdersQuerySchema),
  managerController.getManagerOrders
);
router.patch(
  "/orders/:id/status",
  validate(updateOrderStatusSchema),
  managerController.updateManagerOrderStatus
);

export default router;
