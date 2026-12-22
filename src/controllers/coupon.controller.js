import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as couponService from "../services/coupon.service.js";

export const validateCoupon = asyncHandler(async (req, res) => {
  const result = await couponService.validateCouponForUser(
    req.user._id,
    req.validated.body
  );
  return sendSuccess(res, { data: result });
});
