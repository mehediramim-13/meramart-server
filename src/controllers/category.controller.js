import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as categoryService from "../services/category.service.js";

export const getPublicCategories = asyncHandler(async (_req, res) => {
  const categories = await categoryService.listPublicCategories();
  return sendSuccess(res, { data: categories, meta: { total: categories.length } });
});
