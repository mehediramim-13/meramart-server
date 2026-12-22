import { Router } from "express";
import { ensureDB } from "../middleware/db.middleware.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  publicProductsQuerySchema,
  featuredProductsQuerySchema,
  productIdParamSchema,
} from "../validators/product.validator.js";
import {
  productReviewsQuerySchema,
  createReviewSchema,
} from "../validators/review.validator.js";
import * as storeController from "../controllers/store.controller.js";
import * as categoryController from "../controllers/category.controller.js";
import * as productController from "../controllers/product.controller.js";
import * as reviewController from "../controllers/review.controller.js";

const router = Router();

router.get("/stores", ensureDB, storeController.getPublicStores);
router.get("/categories", ensureDB, categoryController.getPublicCategories);
router.get(
  "/products",
  ensureDB,
  validate(publicProductsQuerySchema),
  productController.getProducts
);
router.get(
  "/products/featured",
  ensureDB,
  validate(featuredProductsQuerySchema),
  productController.getFeaturedProducts
);
router.get(
  "/products/:id",
  ensureDB,
  validate(productIdParamSchema),
  productController.getProductById
);
router.get(
  "/products/:id/reviews",
  ensureDB,
  validate(productReviewsQuerySchema),
  reviewController.getProductReviews
);
router.post(
  "/products/:id/reviews",
  ensureDB,
  requireAuth,
  requireRole(ROLES.CUSTOMER),
  validate(createReviewSchema),
  reviewController.createProductReview
);

export default router;
