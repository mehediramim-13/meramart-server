import mongoose from "mongoose";
import {
  ALL_COUPON_TYPES,
  ALL_ORDER_STATUSES,
  ALL_PAYMENT_METHODS,
  ALL_PAYMENT_STATUSES,
  ORDER_STATUS,
  PAYMENT_STATUS,
} from "../utils/constants.js";

const orderItemSnapshotSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, default: null },
    effectivePrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderTimelineSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ALL_ORDER_STATUSES,
      required: true,
    },
    note: { type: String, default: "", trim: true },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
    },
    items: {
      type: [orderItemSnapshotSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "Order must contain at least one item",
      },
    },
    deliveryInfo: {
      fullName: { type: String, required: true, trim: true, maxlength: 120 },
      phone: { type: String, required: true, trim: true, maxlength: 30 },
      address: { type: String, required: true, trim: true, maxlength: 300 },
      city: { type: String, default: "Dhaka", trim: true, maxlength: 80 },
      area: { type: String, default: "", trim: true, maxlength: 100 },
      notes: { type: String, default: "", trim: true, maxlength: 500 },
    },
    coupon: {
      couponId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Coupon",
        default: null,
      },
      code: { type: String, default: null },
      type: { type: String, enum: [...ALL_COUPON_TYPES, null], default: null },
      value: { type: Number, default: null },
      discountAmount: { type: Number, default: 0, min: 0 },
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    deliveryCharge: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ALL_PAYMENT_METHODS,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ALL_PAYMENT_STATUSES,
      default: PAYMENT_STATUS.UNPAID,
    },
    orderStatus: {
      type: String,
      enum: ALL_ORDER_STATUSES,
      default: ORDER_STATUS.PENDING,
    },
    // COD orders are visible immediately; Stripe orders become visible only after confirmed payment
    isVisibleToManager: {
      type: Boolean,
      default: true,
    },
    stripeSessionId: {
      type: String,
      default: null,
    },
    stripePaymentIntentId: {
      type: String,
      default: null,
    },
    stripeRefundId: {
      type: String,
      default: null,
    },
    // Idempotency guard so stock is never restored more than once
    stockRestored: {
      type: Boolean,
      default: false,
    },
    timeline: {
      type: [orderTimelineSchema],
      default: [],
    },
  },
  { timestamps: true }
);

orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ store: 1, isVisibleToManager: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ stripeSessionId: 1 }, { sparse: true });

export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
