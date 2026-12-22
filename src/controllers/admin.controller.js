import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as userService from "../services/user.service.js";
import * as storeService from "../services/store.service.js";
import * as categoryService from "../services/category.service.js";
import * as paymentService from "../services/payment.service.js";
import * as analyticsService from "../services/analytics.service.js";
import * as couponService from "../services/coupon.service.js";

export const getOverview = asyncHandler(async (_req, res) => {
  const overview = await analyticsService.getAdminOverview();
  return sendSuccess(res, { data: overview });
});

export const getUsers = asyncHandler(async (req, res) => {
  const { users, meta } = await userService.listAdminUsers(req.validated.query);
  return sendSuccess(res, { data: users, meta });
});

export const getManagers = asyncHandler(async (_req, res) => {
  const managers = await userService.listAdminManagers();
  return sendSuccess(res, { data: managers, meta: { total: managers.length } });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const updated = await userService.updateUserStatus(
    req.validated.params.id,
    req.validated.body.isActive,
    req.user._id
  );
  return sendSuccess(res, { data: updated });
});

export const getStores = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const { stores, meta } = await storeService.listAdminStores({ page, limit });
  return sendSuccess(res, { data: stores, meta });
});

export const createStore = asyncHandler(async (req, res) => {
  const store = await storeService.createStore(req.validated.body);
  return sendSuccess(res, { data: store, statusCode: 201 });
});

export const updateStore = asyncHandler(async (req, res) => {
  const store = await storeService.updateStore(
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { data: store });
});

export const deleteStore = asyncHandler(async (req, res) => {
  const result = await storeService.deleteStore(req.validated.params.id);
  return sendSuccess(res, { data: result });
});

export const getCategories = asyncHandler(async (_req, res) => {
  const categories = await categoryService.listAdminCategories();
  return sendSuccess(res, { data: categories, meta: { total: categories.length } });
});

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.validated.body);
  return sendSuccess(res, { data: category, statusCode: 201 });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { data: category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory(req.validated.params.id);
  return sendSuccess(res, { data: result });
});

export const getTransactions = asyncHandler(async (req, res) => {
  const { transactions, meta } = await paymentService.listAdminTransactions(
    req.validated.query
  );
  return sendSuccess(res, { data: transactions, meta });
});

export const getCoupons = asyncHandler(async (_req, res) => {
  const coupons = await couponService.listAdminCoupons();
  return sendSuccess(res, { data: coupons, meta: { total: coupons.length } });
});

export const createCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.createCoupon(req.validated.body);
  return sendSuccess(res, { data: coupon, statusCode: 201 });
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.updateCoupon(
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { data: coupon });
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const result = await couponService.deleteCoupon(req.validated.params.id);
  return sendSuccess(res, { data: result });
});
