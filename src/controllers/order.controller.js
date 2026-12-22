import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as orderService from "../services/order.service.js";

export const createOrder = asyncHandler(async (req, res) => {
  const order = await orderService.createOrder(req.user._id, req.validated.body);
  return sendSuccess(res, { data: order, statusCode: 201 });
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const { orders, meta } = await orderService.listCustomerOrders(
    req.user._id,
    req.validated.query
  );
  return sendSuccess(res, { data: orders, meta });
});

export const getOrderById = asyncHandler(async (req, res) => {
  const order = await orderService.getOrderById(req.validated.params.id, req.user);
  return sendSuccess(res, { data: order });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancelCustomerOrder(
    req.validated.params.id,
    req.user._id,
    req.validated.body?.reason
  );
  return sendSuccess(res, { data: order });
});
