import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as userService from "../services/user.service.js";
import * as analyticsService from "../services/analytics.service.js";

export const getProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    data: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      image: req.user.image,
      phone: req.user.phone,
      address: req.user.address,
      role: req.user.role,
      isActive: req.user.isActive,
      emailVerified: req.user.emailVerified,
      createdAt: req.user.createdAt,
      updatedAt: req.user.updatedAt,
    },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const updatedUser = await userService.updateOwnProfile(req.user._id, req.validated.body);
  return sendSuccess(res, { data: updatedUser });
});

export const getCustomerOverview = asyncHandler(async (req, res) => {
  const overview = await analyticsService.getCustomerOrderStats(req.user._id);
  return sendSuccess(res, { data: overview });
});
