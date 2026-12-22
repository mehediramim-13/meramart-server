import Stripe from "stripe";
import { requireEnv } from "./env.js";

let stripeClient = null;

export function getStripe() {
  if (!stripeClient) {
    const secretKey = requireEnv("STRIPE_SECRET_KEY");
    stripeClient = new Stripe(secretKey);
  }
  return stripeClient;
}

export async function refundPaymentIntent(paymentIntentId, { orderNumber, reason } = {}) {
  if (!paymentIntentId) return null;
  const stripe = getStripe();
  return stripe.refunds.create(
    {
      payment_intent: paymentIntentId,
      reason: "requested_by_customer",
      metadata: {
        orderNumber: orderNumber || "",
        note: reason || "Order cancelled",
      },
    },
    {
      idempotencyKey: `refund-${paymentIntentId}`,
    }
  );
}
