import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as uploadService from "../services/upload.service.js";

export const uploadImage = asyncHandler(async (req, res) => {
  const folder = typeof req.body?.folder === "string" ? req.body.folder : "products";
  const uploaded = await uploadService.uploadImageBuffer(req.file, folder);
  return sendSuccess(res, { data: uploaded, statusCode: 201 });
});
