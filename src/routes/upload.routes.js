import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { uploadSingleImage } from "../middleware/upload.middleware.js";
import * as uploadController from "../controllers/upload.controller.js";

const router = Router();

router.post("/image", requireAuth, uploadSingleImage, uploadController.uploadImage);

export default router;
