import crypto from "node:crypto";
import {
  Cart,
  Coupon,
  Order,
  Product,
  Store,
  Transaction,
} from "../models/index.js";
import { refundPaymentIntent } from "../config/stripe.js";
import { calculateDeliveryCharge, clearCart } from "./cart.service.js";
import { AppError } from "../utils/appError.js";
import {
  COUPON_TYPE,
  CUSTOMER_CANCELLABLE_STATUSES,
  ORDER_STATUS,
  ORDER_STATUS_TRANSITIONS,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  ROLES,
} from "../utils/constants.js";

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function generateOrderNumber() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `MM-${y}${m}${d}-${rand}`;
}

export function computeCouponDiscount(coupon, subtotal) {
  let discount = 0;
  if (coupon.type === COUPON_TYPE.PERCENTAGE) {
    discount = round2((subtotal * coupon.value) / 100);
    if (typeof coupon.maxDiscount === "number" && coupon.maxDiscount > 0) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  } else {
    discount = round2(coupon.value);
  }
  return round2(Math.min(discount, subtotal));
}

async function rollbackReservedStock(reservedItems) {
  if (!reservedItems.length) return;
  await Promise.all(
    reservedItems.map(({ productId, quantity }) =>
      Product.updateOne({ _id: productId }, { $inc: { stock: quantity } })
    )
  );
}

/**
 * Atomically and idempotently restores product stock (and coupon usage count)
 * when an order is cancelled or its Stripe payment expires / fails.
 */
export async function restoreOrderStock(orderId) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, stockRestored: false },
    { $set: { stockRestored: true } },
    { new: true }
  ).lean();

  if (!order) {
    return false;
  }

  await Promise.all(
    order.items.map((item) =>
      Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } })
    )
  );

  if (order.coupon?.couponId) {
    await Coupon.updateOne(
      { _id: order.coupon.couponId, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } }
    );
  }

  return true;
}

export async function createOrder(customerId, payload) {
  const { deliveryInfo, paymentMethod, couponCode } = payload;

  const cart = await Cart.findOne({ customer: customerId }).lean();
  if (!cart || !cart.items || cart.items.length === 0) {
    throw new AppError("Your cart is empty. Add products before placing an order.", 400);
  }

  const productIds = cart.items.map((i) => i.product);
  const products = await Product.find({
    _id: { $in: productIds },
    isActive: true,
  }).lean();

  if (products.length !== cart.items.length) {
    throw new AppError(
      "One or more products in your cart are no longer available. Please review your cart.",
      400
    );
  }

  // Strictly enforce one store per order
  const uniqueStoreIds = new Set(products.map((p) => String(p.store)));
  if (uniqueStoreIds.size !== 1) {
    throw new AppError("All items in an order must belong to a single store.", 400);
  }

  const [storeId] = uniqueStoreIds;
  const store = await Store.findOne({ _id: storeId, isActive: true }).lean();
  if (!store) {
    throw new AppError("The store for your cart items is currently inactive.", 400);
  }

  const productMap = new Map(products.map((p) => [String(p._id), p]));

  // Build immutable item snapshots & compute server-side subtotal
  let subtotal = 0;
  const itemSnapshots = [];

  for (const cartItem of cart.items) {
    const product = productMap.get(String(cartItem.product));
    if (!product) {
      throw new AppError("Product not found in catalog", 400);
    }

    const hasDiscount =
      typeof product.discountPrice === "number" && product.discountPrice < product.price;
    const effectivePrice = hasDiscount ? product.discountPrice : product.price;
    const lineTotal = round2(effectivePrice * cartItem.quantity);

    subtotal = round2(subtotal + lineTotal);

    itemSnapshots.push({
      product: product._id,
      name: product.name,
      image: product.image,
      unit: product.unit,
      price: product.price,
      discountPrice: hasDiscount ? product.discountPrice : null,
      effectivePrice,
      quantity: cartItem.quantity,
      lineTotal,
    });
  }

  // Validate and reserve coupon atomically if provided
  let redeemedCoupon = null;
  let couponDiscount = 0;

  if (couponCode && couponCode.trim()) {
    const normalizedCode = couponCode.trim().toUpperCase();
    const now = new Date();
    const coupon = await Coupon.findOne({ code: normalizedCode }).lean();

    if (!coupon || !coupon.isActive) {
      throw new AppError("Coupon code is invalid or inactive", 400);
    }
    if (coupon.expiry <= now) {
      throw new AppError("This coupon has expired", 400);
    }
    if (coupon.usedCount >= coupon.usageLimit) {
      throw new AppError("This coupon has reached its usage limit", 400);
    }
    if (subtotal < coupon.minOrderAmount) {
      throw new AppError(
        `Minimum order subtotal of ${coupon.minOrderAmount} BDT is required for this coupon`,
        400
      );
    }

    const claimed = await Coupon.findOneAndUpdate(
      {
        _id: coupon._id,
        isActive: true,
        expiry: { $gt: now },
        $expr: { $lt: ["$usedCount", "$usageLimit"] },
      },
      { $inc: { usedCount: 1 } },
      { new: true }
    ).lean();

    if (!claimed) {
      throw new AppError("Coupon could not be redeemed. Please try again.", 409);
    }

    couponDiscount = computeCouponDiscount(claimed, subtotal);
    redeemedCoupon = {
      couponId: claimed._id,
      code: claimed.code,
      type: claimed.type,
      value: claimed.value,
      discountAmount: couponDiscount,
    };
  }

  // Atomically check & decrement stock for each item with full rollback on failure
  const reservedItems = [];
  try {
    for (const item of itemSnapshots) {
      const updated = await Product.findOneAndUpdate(
        {
          _id: item.product,
          store: store._id,
          isActive: true,
          stock: { $gte: item.quantity },
        },
        { $inc: { stock: -item.quantity } },
        { new: true }
      ).lean();

      if (!updated) {
        throw new AppError(
          `Insufficient stock for "${item.name}". Please reduce quantity or remove it.`,
          409
        );
      }

      reservedItems.push({ productId: item.product, quantity: item.quantity });
    }
  } catch (err) {
    await rollbackReservedStock(reservedItems);
    if (redeemedCoupon?.couponId) {
      await Coupon.updateOne(
        { _id: redeemedCoupon.couponId, usedCount: { $gt: 0 } },
        { $inc: { usedCount: -1 } }
      );
    }
    throw err;
  }

  const netAfterDiscount = Math.max(0, round2(subtotal - couponDiscount));
  const deliveryCharge = calculateDeliveryCharge(netAfterDiscount);
  const total = round2(netAfterDiscount + deliveryCharge);
  const isCOD = paymentMethod === PAYMENT_METHOD.COD;
  const orderNumber = generateOrderNumber();

  let order;
  try {
    order = await Order.create({
      orderNumber,
      customer: customerId,
      store: store._id,
      items: itemSnapshots,
      deliveryInfo,
      coupon: redeemedCoupon || {
        couponId: null,
        code: null,
        type: null,
        value: null,
        discountAmount: 0,
      },
      subtotal,
      discount: couponDiscount,
      deliveryCharge,
      total,
      paymentMethod,
      paymentStatus: PAYMENT_STATUS.UNPAID,
      orderStatus: ORDER_STATUS.PENDING,
      // COD reaches manager immediately; Stripe reaches manager ONLY after confirmed payment
      isVisibleToManager: isCOD,
      timeline: [
        {
          status: ORDER_STATUS.PENDING,
          note: isCOD
            ? "Order placed with Cash on Delivery"
            : "Order created. Awaiting Stripe payment confirmation",
          updatedBy: customerId,
          timestamp: new Date(),
        },
      ],
    });
  } catch (err) {
    await rollbackReservedStock(reservedItems);
    if (redeemedCoupon?.couponId) {
      await Coupon.updateOne(
        { _id: redeemedCoupon.couponId, usedCount: { $gt: 0 } },
        { $inc: { usedCount: -1 } }
      );
    }
    throw err;
  }

  if (isCOD) {
    // Record initial COD transaction (Unpaid until Delivered)
    await Transaction.create({
      transactionId: `COD-${order.orderNumber}`,
      order: order._id,
      customer: customerId,
      store: store._id,
      amount: order.total,
      currency: "BDT",
      paymentMethod: PAYMENT_METHOD.COD,
      status: PAYMENT_STATUS.UNPAID,
      eventType: "cod.order.placed",
      time: new Date(),
    });

    // Clear cart immediately for COD orders; Stripe clears cart ONLY on confirmed payment
    await clearCart(customerId);
  }

  return Order.findById(order._id)
    .populate("store", "name slug address contact")
    .populate("customer", "name email phone")
    .lean();
}

export async function listCustomerOrders(customerId, { status, page = 1, limit = 10 }) {
  const filter = { customer: customerId };
  if (status) filter.orderStatus = status;

  const skip = (page - 1) * limit;
  const [orders, total, statsAgg] = await Promise.all([
    Order.find(filter)
      .populate("store", "name slug address")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
    Order.aggregate([
      { $match: { customer: customerId } },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                totalSpent: {
                  $sum: {
                    $cond: [
                      { $eq: ["$paymentStatus", PAYMENT_STATUS.PAID] },
                      "$total",
                      0,
                    ],
                  },
                },
                deliveredOrders: {
                  $sum: {
                    $cond: [
                      { $eq: ["$orderStatus", ORDER_STATUS.DELIVERED] },
                      1,
                      0,
                    ],
                  },
                },
                activeOrders: {
                  $sum: {
                    $cond: [
                      {
                        $not: [
                          {
                            $in: [
                              "$orderStatus",
                              [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED],
                            ],
                          },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          statusBreakdown: [
            { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
            { $project: { _id: 0, status: "$_id", count: 1 } },
          ],
        },
      },
    ]),
  ]);

  const summary = statsAgg[0]?.summary?.[0] || {
    totalOrders: 0,
    totalSpent: 0,
    deliveredOrders: 0,
    activeOrders: 0,
  };
  delete summary._id;

  return {
    orders,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      stats: {
        ...summary,
        statusBreakdown: statsAgg[0]?.statusBreakdown || [],
      },
    },
  };
}

export async function getOrderById(orderId, user) {
  const order = await Order.findById(orderId)
    .populate("store", "name slug address contact manager")
    .populate("customer", "name email phone image")
    .lean();

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (user.role === ROLES.CUSTOMER) {
    if (String(order.customer._id) !== String(user._id)) {
      throw new AppError("You do not have permission to view this order", 403);
    }
  } else if (user.role === ROLES.MANAGER) {
    const managerStore = await Store.findOne({ manager: user._id }).select("_id").lean();
    if (
      !managerStore ||
      String(order.store._id) !== String(managerStore._id) ||
      !order.isVisibleToManager
    ) {
      throw new AppError("Order not found in your store", 404);
    }
  }

  const transaction = await Transaction.findOne({ order: order._id })
    .sort({ time: -1 })
    .lean();

  return { ...order, transaction: transaction || null };
}

async function processOrderCancellation(order, actingUserId, reason) {
  let refundId = null;

  // Trigger Stripe refund if cancelling a paid Stripe order
  if (
    order.paymentMethod === PAYMENT_METHOD.STRIPE &&
    order.paymentStatus === PAYMENT_STATUS.PAID &&
    order.stripePaymentIntentId &&
    !order.stripeRefundId
  ) {
    const refund = await refundPaymentIntent(order.stripePaymentIntentId, {
      orderNumber: order.orderNumber,
      reason,
    });
    refundId = refund?.id || null;
  }

  order.orderStatus = ORDER_STATUS.CANCELLED;
  if (refundId) {
    order.stripeRefundId = refundId;
  }
  order.timeline.push({
    status: ORDER_STATUS.CANCELLED,
    note: refundId ? `${reason} (Stripe refund initiated: ${refundId})` : reason,
    updatedBy: actingUserId,
    timestamp: new Date(),
  });

  await order.save();
  await restoreOrderStock(order._id);

  return Order.findById(order._id)
    .populate("store", "name slug address")
    .populate("customer", "name email phone")
    .lean();
}

export async function cancelCustomerOrder(orderId, customerId, reason) {
  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (!CUSTOMER_CANCELLABLE_STATUSES.includes(order.orderStatus)) {
    throw new AppError(
      `Orders in '${order.orderStatus}' status cannot be cancelled. Only Pending or Confirmed orders can be cancelled.`,
      400
    );
  }

  return processOrderCancellation(
    order,
    customerId,
    reason || "Cancelled by customer"
  );
}

export async function listManagerOrders(storeId, { status, search, page = 1, limit = 20 }) {
  // Stripe orders reach the manager ONLY after payment confirmation (isVisibleToManager: true)
  const filter = {
    store: storeId,
    isVisibleToManager: true,
  };

  if (status) filter.orderStatus = status;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { orderNumber: { $regex: escaped, $options: "i" } },
      { "deliveryInfo.fullName": { $regex: escaped, $options: "i" } },
      { "deliveryInfo.phone": { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate("customer", "name email phone image")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return {
    orders,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function updateManagerOrderStatus(
  storeId,
  orderId,
  managerId,
  { orderStatus: nextStatus, note }
) {
  const order = await Order.findOne({
    _id: orderId,
    store: storeId,
    isVisibleToManager: true,
  });

  if (!order) {
    throw new AppError("Order not found in your store", 404);
  }

  const allowedNext = ORDER_STATUS_TRANSITIONS[order.orderStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Invalid status transition from '${order.orderStatus}' to '${nextStatus}'. Allowed: ${
        allowedNext.length ? allowedNext.join(", ") : "none"
      }.`,
      400
    );
  }

  if (nextStatus === ORDER_STATUS.CANCELLED) {
    return processOrderCancellation(
      order,
      managerId,
      note || "Cancelled by store manager"
    );
  }

  order.orderStatus = nextStatus;

  // COD orders are automatically marked Paid when Delivered
  if (
    nextStatus === ORDER_STATUS.DELIVERED &&
    order.paymentMethod === PAYMENT_METHOD.COD &&
    order.paymentStatus !== PAYMENT_STATUS.PAID
  ) {
    order.paymentStatus = PAYMENT_STATUS.PAID;
    await Transaction.findOneAndUpdate(
      { order: order._id, paymentMethod: PAYMENT_METHOD.COD },
      {
        $set: {
          status: PAYMENT_STATUS.PAID,
          eventType: "cod.order.delivered",
          time: new Date(),
        },
        $setOnInsert: {
          transactionId: `COD-${order.orderNumber}`,
          order: order._id,
          customer: order.customer,
          store: order.store,
          amount: order.total,
          currency: "BDT",
          paymentMethod: PAYMENT_METHOD.COD,
        },
      },
      { upsert: true, new: true }
    );
  }

  order.timeline.push({
    status: nextStatus,
    note: note || `Order status updated to ${nextStatus}`,
    updatedBy: managerId,
    timestamp: new Date(),
  });

  await order.save();

  return Order.findById(order._id)
    .populate("customer", "name email phone")
    .populate("store", "name slug")
    .lean();
}
