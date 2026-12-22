import { Router } from "express";
import * as storeController from "../controllers/store.controller.js";
import * as categoryController from "../controllers/category.controller.js";

const router = Router();

router.get("/stores", storeController.getPublicStores);
router.get("/categories", categoryController.getPublicCategories);

export default router;
