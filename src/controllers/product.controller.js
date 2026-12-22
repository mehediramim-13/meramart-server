import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as productService from "../services/product.service.js";

export const getProducts = asyncHandler(async (req, res) => {
  const { products, meta } = await productService.searchPublicProducts(req.validated.query);
  return sendSuccess(res, { data: products, meta });
});

export const getFeaturedProducts = asyncHandler(async (req, res) => {
  const products = await productService.getFeaturedProducts(req.validated.query);
  return sendSuccess(res, { data: products, meta: { total: products.length } });
});

export const getProductById = asyncHandler(async (req, res) => {
  const product = await productService.getPublicProductById(req.validated.params.id);
  return sendSuccess(res, { data: product });
});
