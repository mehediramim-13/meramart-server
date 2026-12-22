export const ROLES = Object.freeze({
  ADMIN: "admin",
  MANAGER: "manager",
  CUSTOMER: "customer",
});

export const ALL_ROLES = Object.values(ROLES);
export const SIGNUP_ALLOWED_ROLES = [ROLES.CUSTOMER, ROLES.MANAGER];

export const ORDER_STATUS = Object.freeze({
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  READY_FOR_DELIVERY: "Ready for Delivery",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
});

export const ALL_ORDER_STATUSES = Object.values(ORDER_STATUS);

export const CUSTOMER_CANCELLABLE_STATUSES = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
];

export const ORDER_STATUS_TRANSITIONS = Object.freeze({
  [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.PROCESSING, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PROCESSING]: [ORDER_STATUS.READY_FOR_DELIVERY],
  [ORDER_STATUS.READY_FOR_DELIVERY]: [ORDER_STATUS.OUT_FOR_DELIVERY],
  [ORDER_STATUS.OUT_FOR_DELIVERY]: [ORDER_STATUS.DELIVERED],
  [ORDER_STATUS.DELIVERED]: [],
  [ORDER_STATUS.CANCELLED]: [],
});

export const PAYMENT_STATUS = Object.freeze({
  UNPAID: "Unpaid",
  PAID: "Paid",
});

export const ALL_PAYMENT_STATUSES = Object.values(PAYMENT_STATUS);

export const PAYMENT_METHOD = Object.freeze({
  COD: "COD",
  STRIPE: "STRIPE",
});

export const ALL_PAYMENT_METHODS = Object.values(PAYMENT_METHOD);

export const COUPON_TYPE = Object.freeze({
  PERCENTAGE: "percentage",
  FIXED: "fixed",
});

export const ALL_COUPON_TYPES = Object.values(COUPON_TYPE);

export const DELIVERY_CONFIG = Object.freeze({
  FLAT_FEE_BDT: 60,
  FREE_DELIVERY_THRESHOLD_BDT: 1000,
});
