import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as cartService from "../services/cart.service.js";

export const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user._id);
  return sendSuccess(res, { data: cart });
});

export const clearCart = asyncHandler(async (req, res) => {
  const cart = await cartService.clearCart(req.user._id);
  return sendSuccess(res, { data: cart });
});

export const addItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addCartItem(req.user._id, req.validated.body);
  return sendSuccess(res, { data: cart, statusCode: 201 });
});

export const updateItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateCartItem(
    req.user._id,
    req.validated.params.productId,
    req.validated.body.quantity
  );
  return sendSuccess(res, { data: cart });
});

export const removeItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeCartItem(
    req.user._id,
    req.validated.params.productId
  );
  return sendSuccess(res, { data: cart });
});
