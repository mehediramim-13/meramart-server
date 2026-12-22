import { Order, Transaction } from "../models/index.js";
import { getStripe } from "../config/stripe.js";
import { env, requireEnv } from "../config/env.js";
import { clearCart } from "./cart.service.js";
import { restoreOrderStock } from "./order.service.js";
import { AppError } from "../utils/appError.js";
import {
  ORDER_STATUS,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  ROLES,
} from "../utils/constants.js";

function toPaisa(bdtAmount) {
  return Math.max(0, Math.round(Number(bdtAmount) * 100));
}

function buildStripeLineItems(order) {
  // When a coupon discount is applied, send a single authoritative order total line
  // so Stripe's amount_total matches the exact server-side discounted total in BDT.
  if (order.discount > 0) {
    return [
      {
        price_data: {
          currency: "bdt",
          product_data: {
            name: `MeraMart Order #${order.orderNumber}`,
            description: `${order.items.length} item(s) — Subtotal ৳${order.subtotal}, Discount -৳${order.discount}, Delivery ৳${order.deliveryCharge}`,
          },
          unit_amount: toPaisa(order.total),
        },
        quantity: 1,
      },
    ];
  }

  const lineItems = order.items.map((item) => ({
    price_data: {
      currency: "bdt",
      product_data: {
        name: `${item.name} (${item.unit})`,
        images: item.image ? [item.image] : undefined,
      },
      unit_amount: toPaisa(item.effectivePrice),
    },
    quantity: item.quantity,
  }));

  if (order.deliveryCharge > 0) {
    lineItems.push({
      price_data: {
        currency: "bdt",
        product_data: {
          name: "Delivery Charge",
          description: "MeraMart standard grocery delivery",
        },
        unit_amount: toPaisa(order.deliveryCharge),
      },
      quantity: 1,
    });
  }

  return lineItems;
}

export async function createCheckoutSession(customerId, customerEmail, orderId) {
  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  if (order.paymentMethod !== PAYMENT_METHOD.STRIPE) {
    throw new AppError("This order is not configured for Stripe payment", 400);
  }
  if (order.paymentStatus === PAYMENT_STATUS.PAID) {
    throw new AppError("This order has already been paid", 400);
  }
  if (order.orderStatus === ORDER_STATUS.CANCELLED) {
    throw new AppError("Cannot pay for a cancelled order", 400);
  }
  if (order.total <= 0) {
    throw new AppError("Invalid order total for payment", 400);
  }

  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    customer_email: customerEmail || undefined,
    line_items: buildStripeLineItems(order),
    success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_URL}/payment/cancel`,
    metadata: {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      customerId: String(order.customer),
      storeId: String(order.store),
    },
  });

  order.stripeSessionId = session.id;
  await order.save();

  return {
    sessionId: session.id,
    url: session.url,
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    amount: order.total,
    currency: "BDT",
  };
}

/**
 * Idempotently marks a Stripe order Paid, reveals it to the store manager,
 * records the Paid Transaction, and clears the customer's cart.
 */
async function markStripeOrderPaid(session, eventType) {
  if (session.payment_status !== "paid") {
    return null;
  }

  const orderId = session.metadata?.orderId;
  const query = orderId ? { _id: orderId } : { stripeSessionId: session.id };
  const order = await Order.findOne(query);
  if (!order) {
    return null;
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id || null;

  const transactionId = paymentIntentId || session.id;
  const now = new Date();

  // Upsert transaction idempotently
  await Transaction.findOneAndUpdate(
    { order: order._id, paymentMethod: PAYMENT_METHOD.STRIPE },
    {
      $set: {
        transactionId,
        status: PAYMENT_STATUS.PAID,
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
        eventType,
        failureReason: "",
        time: now,
      },
      $setOnInsert: {
        order: order._id,
        customer: order.customer,
        store: order.store,
        amount: order.total,
        currency: "BDT",
        paymentMethod: PAYMENT_METHOD.STRIPE,
      },
    },
    { upsert: true, new: true }
  );

  // Atomically flip order from Unpaid -> Paid (idempotent guard)
  const updatedOrder = await Order.findOneAndUpdate(
    { _id: order._id, paymentStatus: { $ne: PAYMENT_STATUS.PAID } },
    {
      $set: {
        paymentStatus: PAYMENT_STATUS.PAID,
        isVisibleToManager: true,
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
      },
      $push: {
        timeline: {
          status: order.orderStatus,
          note: `Stripe payment confirmed (${transactionId})`,
          updatedBy: order.customer,
          timestamp: now,
        },
      },
    },
    { new: true }
  ).lean();

  // Clear customer cart ONLY after confirmed Stripe payment
  if (updatedOrder) {
    await clearCart(order.customer);
    return updatedOrder;
  }

  return Order.findById(order._id).lean();
}

/**
 * Idempotently handles failed or expired Stripe Checkout Sessions:
 * saves Unpaid transaction, cancels unpaid order, and restores stock once.
 */
async function markStripeOrderFailedOrExpired(session, eventType, reason) {
  const orderId = session.metadata?.orderId;
  const query = orderId ? { _id: orderId } : { stripeSessionId: session.id };
  const order = await Order.findOne(query);
  if (!order) {
    return null;
  }

  // Never downgrade an already-paid order
  if (order.paymentStatus === PAYMENT_STATUS.PAID) {
    return order.toObject();
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id || null;

  const transactionId = paymentIntentId || session.id;
  const now = new Date();

  await Transaction.findOneAndUpdate(
    { order: order._id, paymentMethod: PAYMENT_METHOD.STRIPE },
    {
      $set: {
        transactionId,
        status: PAYMENT_STATUS.UNPAID,
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
        eventType,
        failureReason: reason,
        time: now,
      },
      $setOnInsert: {
        order: order._id,
        customer: order.customer,
        store: order.store,
        amount: order.total,
        currency: "BDT",
        paymentMethod: PAYMENT_METHOD.STRIPE,
      },
    },
    { upsert: true, new: true }
  );

  // Cancel unpaid order idempotently and restore stock once
  const cancelledOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentStatus: PAYMENT_STATUS.UNPAID,
      orderStatus: { $ne: ORDER_STATUS.CANCELLED },
    },
    {
      $set: {
        orderStatus: ORDER_STATUS.CANCELLED,
        isVisibleToManager: false,
      },
      $push: {
        timeline: {
          status: ORDER_STATUS.CANCELLED,
          note: reason,
          updatedBy: null,
          timestamp: now,
        },
      },
    },
    { new: true }
  ).lean();

  await restoreOrderStock(order._id);
  return cancelledOrder || Order.findById(order._id).lean();
}

export async function handleStripeWebhook(rawBody, signatureHeader, ensureDbConnected) {
  if (!signatureHeader) {
    throw new AppError("Missing Stripe-Signature header", 400);
  }

  const stripe = getStripe();
  const webhookSecret = requireEnv("STRIPE_WEBHOOK_SECRET");

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
  } catch (err) {
    throw new AppError(`Webhook signature verification failed: ${err.message}`, 400);
  }

  if (typeof ensureDbConnected === "function") {
    await ensureDbConnected();
  }

  const session = event.data?.object;

  switch (event.type) {
    case "checkout.session.completed": {
      if (session.payment_status === "paid") {
        await markStripeOrderPaid(session, event.type);
      } else {
        // Async payment pending: record Unpaid transaction without clearing cart or exposing to manager yet
        const orderId = session.metadata?.orderId;
        const order = orderId
          ? await Order.findById(orderId).lean()
          : await Order.findOne({ stripeSessionId: session.id }).lean();
        if (order && order.paymentStatus !== PAYMENT_STATUS.PAID) {
          await Transaction.findOneAndUpdate(
            { order: order._id, paymentMethod: PAYMENT_METHOD.STRIPE },
            {
              $set: {
                transactionId: session.id,
                status: PAYMENT_STATUS.UNPAID,
                stripeSessionId: session.id,
                eventType: event.type,
                time: new Date(),
              },
              $setOnInsert: {
                order: order._id,
                customer: order.customer,
                store: order.store,
                amount: order.total,
                currency: "BDT",
                paymentMethod: PAYMENT_METHOD.STRIPE,
              },
            },
            { upsert: true }
          );
        }
      }
      break;
    }

    case "checkout.session.async_payment_succeeded": {
      if (session.payment_status === "paid") {
        await markStripeOrderPaid(session, event.type);
      }
      break;
    }

    case "checkout.session.async_payment_failed": {
      await markStripeOrderFailedOrExpired(
        session,
        event.type,
        "Stripe async payment failed"
      );
      break;
    }

    case "checkout.session.expired": {
      await markStripeOrderFailedOrExpired(
        session,
        event.type,
        "Stripe checkout session expired"
      );
      break;
    }

    default:
      break;
  }

  return { received: true, eventType: event.type };
}

export async function getPaymentSessionStatus(sessionId, user) {
  let order = await Order.findOne({ stripeSessionId: sessionId })
    .populate("store", "name slug")
    .lean();

  const stripe = getStripe();
  let stripeSession = null;
  try {
    stripeSession = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (err) {
    throw new AppError(`Unable to retrieve Stripe session: ${err.message}`, 404);
  }

  if (!order && stripeSession?.metadata?.orderId) {
    order = await Order.findById(stripeSession.metadata.orderId)
      .populate("store", "name slug")
      .lean();
  }

  if (!order) {
    throw new AppError("Order not found for this payment session", 404);
  }

  if (
    user.role !== ROLES.ADMIN &&
    String(order.customer) !== String(user._id)
  ) {
    throw new AppError("You do not have permission to access this payment session", 403);
  }

  // Idempotent sync in case the user returned to /payment/success before webhook delivery
  if (
    stripeSession.payment_status === "paid" &&
    order.paymentStatus !== PAYMENT_STATUS.PAID
  ) {
    await markStripeOrderPaid(stripeSession, "session.retrieve.sync");
    order = await Order.findById(order._id).populate("store", "name slug").lean();
  } else if (
    stripeSession.status === "expired" &&
    order.paymentStatus !== PAYMENT_STATUS.PAID &&
    order.orderStatus !== ORDER_STATUS.CANCELLED
  ) {
    await markStripeOrderFailedOrExpired(
      stripeSession,
      "session.retrieve.expired",
      "Stripe checkout session expired"
    );
    order = await Order.findById(order._id).populate("store", "name slug").lean();
  }

  const transaction = await Transaction.findOne({ order: order._id })
    .sort({ time: -1 })
    .lean();

  let clientStatus = "unpaid";
  if (order.paymentStatus === PAYMENT_STATUS.PAID) {
    clientStatus = "paid";
  } else if (
    stripeSession.status === "expired" ||
    order.orderStatus === ORDER_STATUS.CANCELLED ||
    transaction?.eventType === "checkout.session.async_payment_failed"
  ) {
    clientStatus = "failed";
  }

  return {
    sessionId,
    status: clientStatus,
    stripeSessionStatus: stripeSession.status,
    stripePaymentStatus: stripeSession.payment_status,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    order,
    transaction: transaction || null,
  };
}

export async function listAdminTransactions({
  status,
  paymentMethod,
  store,
  search,
  page = 1,
  limit = 20,
}) {
  const filter = {};
  if (status) filter.status = status;
  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (store) filter.store = store;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { transactionId: { $regex: escaped, $options: "i" } },
      { stripeSessionId: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (page - 1) * limit;
  const [transactions, total] = await Promise.all([
    Transaction.find(filter)
      .populate("order", "orderNumber orderStatus total paymentMethod paymentStatus")
      .populate("customer", "name email phone")
      .populate("store", "name slug")
      .sort({ time: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return {
    transactions,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}
