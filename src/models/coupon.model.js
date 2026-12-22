import mongoose from "mongoose";
import { ALL_COUPON_TYPES } from "../utils/constants.js";

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 40,
    },
    type: {
      type: String,
      enum: ALL_COUPON_TYPES,
      required: true,
    },
    value: {
      type: Number,
      required: true,
      min: 0.01,
    },
    minOrderAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxDiscount: {
      type: Number,
      default: null,
      min: 0,
    },
    expiry: {
      type: Date,
      required: true,
    },
    usageLimit: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Usage limit must be an integer",
      },
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

couponSchema.index({ isActive: 1, expiry: 1 });

export const Coupon = mongoose.models.Coupon || mongoose.model("Coupon", couponSchema);
