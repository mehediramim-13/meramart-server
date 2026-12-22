import { Router } from "express";
import { validate } from "../middleware/validate.middleware.js";
import {
  publicProductsQuerySchema,
  productIdParamSchema,
} from "../validators/product.validator.js";
import * as storeController from "../controllers/store.controller.js";
import * as categoryController from "../controllers/category.controller.js";
import * as productController from "../controllers/product.controller.js";

const router = Router();

router.get("/stores", storeController.getPublicStores);
router.get("/categories", categoryController.getPublicCategories);
router.get("/products", validate(publicProductsQuerySchema), productController.getProducts);
router.get(
  "/products/:id",
  validate(productIdParamSchema),
  productController.getProductById
);

export default router;
