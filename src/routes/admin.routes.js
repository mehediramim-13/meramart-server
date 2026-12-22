import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  adminUsersQuerySchema,
  updateUserStatusSchema,
} from "../validators/admin.validator.js";
import {
  createStoreSchema,
  updateStoreSchema,
  storeIdParamSchema,
} from "../validators/store.validator.js";
import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdParamSchema,
} from "../validators/category.validator.js";
import { adminTransactionsQuerySchema } from "../validators/payment.validator.js";
import {
  createCouponSchema,
  updateCouponSchema,
  couponIdParamSchema,
} from "../validators/coupon.validator.js";
import * as adminController from "../controllers/admin.controller.js";

const router = Router();

router.use(requireAuth, requireRole(ROLES.ADMIN));

// Overview Analytics
router.get("/overview", adminController.getOverview);

// Users & Managers
router.get("/users", validate(adminUsersQuerySchema), adminController.getUsers);
router.get("/managers", adminController.getManagers);
router.patch(
  "/users/:id/status",
  validate(updateUserStatusSchema),
  adminController.updateUserStatus
);

// Stores CRUD
router.get("/stores", adminController.getStores);
router.post("/stores", validate(createStoreSchema), adminController.createStore);
router.patch("/stores/:id", validate(updateStoreSchema), adminController.updateStore);
router.delete("/stores/:id", validate(storeIdParamSchema), adminController.deleteStore);

// Categories CRUD
router.get("/categories", adminController.getCategories);
router.post("/categories", validate(createCategorySchema), adminController.createCategory);
router.patch(
  "/categories/:id",
  validate(updateCategorySchema),
  adminController.updateCategory
);
router.delete(
  "/categories/:id",
  validate(categoryIdParamSchema),
  adminController.deleteCategory
);

// Transactions
router.get(
  "/transactions",
  validate(adminTransactionsQuerySchema),
  adminController.getTransactions
);

// Coupons CRUD
router.get("/coupons", adminController.getCoupons);
router.post("/coupons", validate(createCouponSchema), adminController.createCoupon);
router.patch(
  "/coupons/:id",
  validate(updateCouponSchema),
  adminController.updateCoupon
);
router.delete(
  "/coupons/:id",
  validate(couponIdParamSchema),
  adminController.deleteCoupon
);

export default router;
