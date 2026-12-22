import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as userService from "../services/user.service.js";

export const updateProfile = asyncHandler(async (req, res) => {
  const updatedUser = await userService.updateOwnProfile(req.user._id, req.validated.body);
  return sendSuccess(res, { data: updatedUser });
});
