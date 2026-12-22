import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../utils/constants.js";
import {
  publicProductsQuerySchema,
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

router.get("/stores", storeController.getPublicStores);
router.get("/categories", categoryController.getPublicCategories);
router.get("/products", validate(publicProductsQuerySchema), productController.getProducts);
router.get(
  "/products/:id",
  validate(productIdParamSchema),
  productController.getProductById
);
router.get(
  "/products/:id/reviews",
  validate(productReviewsQuerySchema),
  reviewController.getProductReviews
);
router.post(
  "/products/:id/reviews",
  requireAuth,
  requireRole(ROLES.CUSTOMER),
  validate(createReviewSchema),
  reviewController.createProductReview
);

export default router;
