import mongoose from "mongoose";
import { Order, Product, Review } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { ORDER_STATUS } from "../utils/constants.js";

async function recalculateProductRating(productId) {
  const objId = new mongoose.Types.ObjectId(productId);
  const [agg] = await Review.aggregate([
    { $match: { product: objId } },
    {
      $group: {
        _id: "$product",
        ratingAvg: { $avg: "$rating" },
        ratingCount: { $sum: 1 },
      },
    },
  ]);

  const ratingAvg = agg ? Math.round(agg.ratingAvg * 100) / 100 : 0;
  const ratingCount = agg ? agg.ratingCount : 0;

  await Product.updateOne(
    { _id: objId },
    { $set: { ratingAvg, ratingCount } }
  );

  return { ratingAvg, ratingCount };
}

export async function listProductReviews(productId, { page = 1, limit = 10 }) {
  const productExists = await Product.exists({ _id: productId });
  if (!productExists) {
    throw new AppError("Product not found", 404);
  }

  const skip = (page - 1) * limit;
  const objId = new mongoose.Types.ObjectId(productId);

  const [reviews, total, ratingDist] = await Promise.all([
    Review.find({ product: objId })
      .populate("customer", "name image")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments({ product: objId }),
    Review.aggregate([
      { $match: { product: objId } },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
      { $project: { _id: 0, rating: "$_id", count: 1 } },
      { $sort: { rating: -1 } },
    ]),
  ]);

  return {
    reviews,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      ratingDistribution: ratingDist,
    },
  };
}

export async function createProductReview(productId, customerId, { rating, comment }) {
  const product = await Product.findById(productId).lean();
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  // Strictly require a Delivered order containing this product by this customer
  const deliveredOrder = await Order.findOne({
    customer: customerId,
    orderStatus: ORDER_STATUS.DELIVERED,
    "items.product": product._id,
  })
    .select("_id")
    .lean();

  if (!deliveredOrder) {
    throw new AppError(
      "Only customers with a Delivered order containing this product can submit a review.",
      403
    );
  }

  const existing = await Review.exists({
    product: product._id,
    customer: customerId,
  });
  if (existing) {
    throw new AppError("You have already reviewed this product", 409);
  }

  const review = await Review.create({
    product: product._id,
    customer: customerId,
    order: deliveredOrder._id,
    rating,
    comment,
  });

  const ratingStats = await recalculateProductRating(product._id);

  const populated = await Review.findById(review._id)
    .populate("customer", "name image")
    .lean();

  return {
    review: populated,
    productRating: ratingStats,
  };
}
