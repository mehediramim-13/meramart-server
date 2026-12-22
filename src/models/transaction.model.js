import mongoose from "mongoose";
import {
  ALL_PAYMENT_METHODS,
  ALL_PAYMENT_STATUSES,
  PAYMENT_STATUS,
} from "../utils/constants.js";

const transactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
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
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "BDT",
      uppercase: true,
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: ALL_PAYMENT_METHODS,
      required: true,
    },
    status: {
      type: String,
      enum: ALL_PAYMENT_STATUSES,
      default: PAYMENT_STATUS.UNPAID,
    },
    stripeSessionId: {
      type: String,
      default: null,
    },
    stripePaymentIntentId: {
      type: String,
      default: null,
    },
    eventType: {
      type: String,
      default: "",
      trim: true,
    },
    failureReason: {
      type: String,
      default: "",
      trim: true,
    },
    time: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

transactionSchema.index({ order: 1, time: -1 });
transactionSchema.index({ customer: 1, time: -1 });
transactionSchema.index({ store: 1, status: 1, time: -1 });
transactionSchema.index({ status: 1, time: -1 });
transactionSchema.index({ stripeSessionId: 1 }, { sparse: true });

export const Transaction =
  mongoose.models.Transaction || mongoose.model("Transaction", transactionSchema);
