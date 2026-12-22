import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as productService from "../services/product.service.js";

export const getManagerProducts = asyncHandler(async (req, res) => {
  const { products, meta } = await productService.listManagerProducts(
    req.managerStore._id,
    req.validated.query
  );
  return sendSuccess(res, { data: products, meta });
});

export const createManagerProduct = asyncHandler(async (req, res) => {
  const product = await productService.createManagerProduct(
    req.managerStore._id,
    req.validated.body
  );
  return sendSuccess(res, { data: product, statusCode: 201 });
});

export const updateManagerProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateManagerProduct(
    req.managerStore._id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { data: product });
});

export const deleteManagerProduct = asyncHandler(async (req, res) => {
  const result = await productService.deleteManagerProduct(
    req.managerStore._id,
    req.validated.params.id
  );
  return sendSuccess(res, { data: result });
});
