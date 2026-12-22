import { Cart, Product } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { DELIVERY_CONFIG } from "../utils/constants.js";

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function calculateDeliveryCharge(amountAfterDiscount) {
  if (amountAfterDiscount <= 0) return 0;
  return amountAfterDiscount >= DELIVERY_CONFIG.FREE_DELIVERY_THRESHOLD_BDT
    ? 0
    : DELIVERY_CONFIG.FLAT_FEE_BDT;
}

async function formatCartResponse(cartDoc) {
  if (!cartDoc) {
    return {
      store: null,
      items: [],
      summary: {
        itemCount: 0,
        uniqueItems: 0,
        originalSubtotal: 0,
        productDiscount: 0,
        subtotal: 0,
        deliveryCharge: 0,
        freeDeliveryThreshold: DELIVERY_CONFIG.FREE_DELIVERY_THRESHOLD_BDT,
        total: 0,
      },
    };
  }

  const populated = await Cart.findById(cartDoc._id)
    .populate("store", "name slug address isActive")
    .populate({
      path: "items.product",
      select: "name slug image unit price discountPrice stock isActive store category",
      populate: { path: "category", select: "name slug" },
    })
    .lean();

  if (!populated) {
    return formatCartResponse(null);
  }

  // Filter out any products that were deleted or deactivated
  const validItems = [];
  let originalSubtotal = 0;
  let subtotal = 0;
  let itemCount = 0;

  for (const entry of populated.items || []) {
    const p = entry.product;
    if (!p || !p.isActive) continue;

    const hasDiscount = typeof p.discountPrice === "number" && p.discountPrice < p.price;
    const effectivePrice = hasDiscount ? p.discountPrice : p.price;
    const lineTotal = round2(effectivePrice * entry.quantity);
    const originalLineTotal = round2(p.price * entry.quantity);

    originalSubtotal = round2(originalSubtotal + originalLineTotal);
    subtotal = round2(subtotal + lineTotal);
    itemCount += entry.quantity;

    validItems.push({
      product: {
        _id: p._id,
        name: p.name,
        slug: p.slug,
        image: p.image,
        unit: p.unit,
        price: p.price,
        discountPrice: p.discountPrice,
        effectivePrice,
        stock: p.stock,
        inStock: p.stock > 0,
        category: p.category,
      },
      quantity: entry.quantity,
      lineTotal,
      exceedsStock: entry.quantity > p.stock,
    });
  }

  const productDiscount = round2(originalSubtotal - subtotal);
  const deliveryCharge = calculateDeliveryCharge(subtotal);
  const total = round2(subtotal + deliveryCharge);

  return {
    store: validItems.length > 0 ? populated.store : null,
    items: validItems,
    summary: {
      itemCount,
      uniqueItems: validItems.length,
      originalSubtotal,
      productDiscount,
      subtotal,
      deliveryCharge,
      freeDeliveryThreshold: DELIVERY_CONFIG.FREE_DELIVERY_THRESHOLD_BDT,
      total,
    },
  };
}

export async function getCart(customerId) {
  const cart = await Cart.findOne({ customer: customerId });
  return formatCartResponse(cart);
}

export async function addCartItem(customerId, { productId, quantity, replaceStore }) {
  const product = await Product.findOne({ _id: productId, isActive: true })
    .populate("store", "name isActive")
    .lean();

  if (!product || !product.store?.isActive) {
    throw new AppError("Product not found or store is inactive", 404);
  }

  if (product.stock <= 0) {
    throw new AppError(`"${product.name}" is currently out of stock`, 400);
  }

  let cart = await Cart.findOne({ customer: customerId });
  if (!cart) {
    cart = new Cart({
      customer: customerId,
      store: product.store._id,
      items: [],
    });
  }

  // Enforce one store per cart/order
  if (
    cart.items.length > 0 &&
    cart.store &&
    String(cart.store) !== String(product.store._id)
  ) {
    if (!replaceStore) {
      throw new AppError(
        "Your cart contains items from a different store. Clear your cart first or set replaceStore to true.",
        409
      );
    }
    cart.items = [];
    cart.store = product.store._id;
  }

  if (!cart.store) {
    cart.store = product.store._id;
  }

  const existingIndex = cart.items.findIndex(
    (item) => String(item.product) === String(product._id)
  );

  const nextQuantity =
    existingIndex >= 0 ? cart.items[existingIndex].quantity + quantity : quantity;

  if (nextQuantity > product.stock) {
    throw new AppError(
      `Only ${product.stock} unit(s) of "${product.name}" available in stock`,
      400
    );
  }

  if (existingIndex >= 0) {
    cart.items[existingIndex].quantity = nextQuantity;
  } else {
    cart.items.push({ product: product._id, quantity: nextQuantity });
  }

  await cart.save();
  return formatCartResponse(cart);
}

export async function updateCartItem(customerId, productId, quantity) {
  const cart = await Cart.findOne({ customer: customerId });
  if (!cart || cart.items.length === 0) {
    throw new AppError("Cart is empty", 404);
  }

  const itemIndex = cart.items.findIndex(
    (item) => String(item.product) === String(productId)
  );
  if (itemIndex === -1) {
    throw new AppError("Product not found in cart", 404);
  }

  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) {
    throw new AppError("Product is no longer available", 404);
  }

  if (quantity > product.stock) {
    throw new AppError(
      `Only ${product.stock} unit(s) of "${product.name}" available in stock`,
      400
    );
  }

  cart.items[itemIndex].quantity = quantity;
  await cart.save();
  return formatCartResponse(cart);
}

export async function removeCartItem(customerId, productId) {
  const cart = await Cart.findOne({ customer: customerId });
  if (!cart) {
    return formatCartResponse(null);
  }

  const beforeLen = cart.items.length;
  cart.items = cart.items.filter(
    (item) => String(item.product) !== String(productId)
  );

  if (cart.items.length === beforeLen) {
    throw new AppError("Product not found in cart", 404);
  }

  if (cart.items.length === 0) {
    cart.store = null;
  }

  await cart.save();
  return formatCartResponse(cart);
}

export async function clearCart(customerId) {
  await Cart.findOneAndUpdate(
    { customer: customerId },
    { $set: { items: [], store: null } },
    { new: true }
  );
  return formatCartResponse(null);
}
