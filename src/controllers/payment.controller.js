import { connectDB } from "../config/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as paymentService from "../services/payment.service.js";

export const createCheckoutSession = asyncHandler(async (req, res) => {
  const data = await paymentService.createCheckoutSession(
    req.user._id,
    req.user.email,
    req.validated.body.orderId
  );
  return sendSuccess(res, { data, statusCode: 201 });
});

export const stripeWebhook = asyncHandler(async (req, res) => {
  await connectDB();
  const signature = req.headers["stripe-signature"];
  const result = await paymentService.handleStripeWebhook(req.body, signature);
  return sendSuccess(res, { data: result });
});

export const getSessionStatus = asyncHandler(async (req, res) => {
  const data = await paymentService.getPaymentSessionStatus(
    req.validated.params.sessionId,
    req.user
  );
  return sendSuccess(res, { data });
});
