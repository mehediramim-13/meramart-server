import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as storeService from "../services/store.service.js";

export const getPublicStores = asyncHandler(async (_req, res) => {
  const stores = await storeService.listPublicStores();
  return sendSuccess(res, { data: stores, meta: { total: stores.length } });
});
