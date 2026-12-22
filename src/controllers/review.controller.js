import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as reviewService from "../services/review.service.js";

export const getProductReviews = asyncHandler(async (req, res) => {
  const { reviews, meta } = await reviewService.listProductReviews(
    req.validated.params.id,
    req.validated.query
  );
  return sendSuccess(res, { data: reviews, meta });
});

export const createProductReview = asyncHandler(async (req, res) => {
  const result = await reviewService.createProductReview(
    req.validated.params.id,
    req.user._id,
    req.validated.body
  );
  return sendSuccess(res, { data: result, statusCode: 201 });
});
