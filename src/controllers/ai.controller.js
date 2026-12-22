import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as aiService from "../services/ai.service.js";

export const chat = asyncHandler(async (req, res) => {
  const result = await aiService.chatWithGroceryAssistant(req.validated.body);
  return sendSuccess(res, { data: result });
});
