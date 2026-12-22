import { Product, Wishlist } from "../models/index.js";
import { AppError } from "../utils/appError.js";

async function formatWishlist(customerId) {
  const doc = await Wishlist.findOne({ customer: customerId })
    .populate({
      path: "products",
      match: { isActive: true },
      populate: [
        { path: "category", select: "name slug" },
        { path: "store", select: "name slug isActive" },
      ],
    })
    .lean();

  const products = (doc?.products || [])
    .filter((p) => p && p.store?.isActive)
    .map((p) => {
      const hasDiscount =
        typeof p.discountPrice === "number" && p.discountPrice < p.price;
      return {
        ...p,
        effectivePrice: hasDiscount ? p.discountPrice : p.price,
        inStock: p.stock > 0,
      };
    });

  return {
    products,
    count: products.length,
  };
}

export async function getWishlist(customerId) {
  return formatWishlist(customerId);
}

export async function addToWishlist(customerId, productId) {
  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  await Wishlist.findOneAndUpdate(
    { customer: customerId },
    { $addToSet: { products: product._id } },
    { upsert: true, new: true }
  );

  return formatWishlist(customerId);
}

export async function removeFromWishlist(customerId, productId) {
  await Wishlist.findOneAndUpdate(
    { customer: customerId },
    { $pull: { products: productId } },
    { new: true }
  );

  return formatWishlist(customerId);
}
