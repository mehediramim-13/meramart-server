import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as wishlistService from "../services/wishlist.service.js";

export const getWishlist = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.getWishlist(req.user._id);
  return sendSuccess(res, { data: wishlist });
});

export const addToWishlist = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.addToWishlist(
    req.user._id,
    req.validated.body.productId
  );
  return sendSuccess(res, { data: wishlist, statusCode: 201 });
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.removeFromWishlist(
    req.user._id,
    req.validated.params.productId
  );
  return sendSuccess(res, { data: wishlist });
});
