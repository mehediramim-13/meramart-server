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
import * as managerController from "../controllers/manager.controller.js";

const router = Router();

// Every manager route verifies authentication, manager role, and resolves the manager's assigned store from DB
router.use(requireAuth, requireRole(ROLES.MANAGER), attachManagerStore);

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

export default router;
