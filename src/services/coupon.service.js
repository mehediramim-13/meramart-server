import { Coupon } from "../models/index.js";
import { getCart, calculateDeliveryCharge } from "./cart.service.js";
import { computeCouponDiscount } from "./order.service.js";
import { AppError } from "../utils/appError.js";
import { COUPON_TYPE } from "../utils/constants.js";

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export async function listAdminCoupons() {
  return Coupon.find({}).sort({ createdAt: -1 }).lean();
}

export async function createCoupon(payload) {
  const coupon = await Coupon.create({
    code: payload.code.toUpperCase(),
    type: payload.type,
    value: payload.value,
    minOrderAmount: payload.minOrderAmount ?? 0,
    maxDiscount: payload.maxDiscount ?? null,
    expiry: payload.expiry,
    usageLimit: payload.usageLimit,
    isActive: payload.isActive ?? true,
  });
  return coupon.toObject();
}

export async function updateCoupon(couponId, payload) {
  const coupon = await Coupon.findById(couponId);
  if (!coupon) {
    throw new AppError("Coupon not found", 404);
  }

  const nextType = payload.type ?? coupon.type;
  const nextValue = payload.value ?? coupon.value;
  if (nextType === COUPON_TYPE.PERCENTAGE && nextValue > 100) {
    throw new AppError("Percentage coupon value cannot exceed 100", 400);
  }

  if (payload.code !== undefined) coupon.code = payload.code.toUpperCase();
  if (payload.type !== undefined) coupon.type = payload.type;
  if (payload.value !== undefined) coupon.value = payload.value;
  if (payload.minOrderAmount !== undefined) coupon.minOrderAmount = payload.minOrderAmount;
  if (payload.maxDiscount !== undefined) coupon.maxDiscount = payload.maxDiscount;
  if (payload.expiry !== undefined) coupon.expiry = payload.expiry;
  if (payload.usageLimit !== undefined) coupon.usageLimit = payload.usageLimit;
  if (payload.isActive !== undefined) coupon.isActive = payload.isActive;

  await coupon.save();
  return coupon.toObject();
}

export async function deleteCoupon(couponId) {
  const deleted = await Coupon.findByIdAndDelete(couponId).lean();
  if (!deleted) {
    throw new AppError("Coupon not found", 404);
  }
  return { id: String(couponId), deleted: true };
}

export async function validateCouponForUser(userId, { code, subtotal }) {
  const normalizedCode = code.trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalizedCode }).lean();

  if (!coupon || !coupon.isActive) {
    throw new AppError("Invalid or inactive coupon code", 400);
  }
  if (coupon.expiry <= new Date()) {
    throw new AppError("This coupon has expired", 400);
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    throw new AppError("This coupon has reached its maximum usage limit", 400);
  }

  let effectiveSubtotal = subtotal;
  if (effectiveSubtotal === undefined) {
    const cart = await getCart(userId);
    effectiveSubtotal = cart.summary.subtotal;
  }

  if (effectiveSubtotal <= 0) {
    throw new AppError("Cart subtotal must be greater than 0 to apply a coupon", 400);
  }

  if (effectiveSubtotal < coupon.minOrderAmount) {
    throw new AppError(
      `Minimum order subtotal of ${coupon.minOrderAmount} BDT is required for this coupon`,
      400
    );
  }

  const discountAmount = computeCouponDiscount(coupon, effectiveSubtotal);
  const discountedSubtotal = Math.max(0, round2(effectiveSubtotal - discountAmount));
  const deliveryCharge = calculateDeliveryCharge(discountedSubtotal);
  const estimatedTotal = round2(discountedSubtotal + deliveryCharge);

  return {
    valid: true,
    coupon: {
      id: String(coupon._id),
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minOrderAmount: coupon.minOrderAmount,
      maxDiscount: coupon.maxDiscount,
      expiry: coupon.expiry,
      remainingUses: Math.max(0, coupon.usageLimit - coupon.usedCount),
    },
    subtotal: effectiveSubtotal,
    discountAmount,
    discountedSubtotal,
    deliveryCharge,
    estimatedTotal,
  };
}
