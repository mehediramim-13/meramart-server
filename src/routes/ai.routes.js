import { Router } from "express";
import { aiLimiter } from "../middleware/rateLimit.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { aiChatSchema } from "../validators/ai.validator.js";
import * as aiController from "../controllers/ai.controller.js";

const router = Router();

router.post("/chat", aiLimiter, validate(aiChatSchema), aiController.chat);

export default router;
