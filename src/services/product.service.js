import mongoose from "mongoose";
import { Product, Category, Store, Order } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { slugify } from "../utils/slugify.js";

function enrichProduct(p) {
  const hasDiscount =
    typeof p.discountPrice === "number" && p.discountPrice < p.price;
  const effectivePrice = hasDiscount ? p.discountPrice : p.price;
  const discountPercent = hasDiscount
    ? Math.round(((p.price - p.discountPrice) / p.price) * 100)
    : 0;

  return {
    ...p,
    effectivePrice,
    discountPercent,
    inStock: p.stock > 0,
  };
}

async function generateUniqueProductSlug(storeId, name, excludeId = null) {
  const base = slugify(name) || "product";
  let candidate = base;
  let counter = 1;
  while (true) {
    const query = { store: storeId, slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Product.exists(query);
    if (!exists) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

export async function listManagerProducts(storeId, query) {
  const { search, category, inStock, featured, isActive, page = 1, limit = 20 } = query;
  const filter = { store: storeId };

  if (category) filter.category = category;
  if (typeof isActive === "boolean") filter.isActive = isActive;
  if (typeof featured === "boolean") filter.isFeatured = featured;
  if (inStock === true) filter.stock = { $gt: 0 };
  if (inStock === false) filter.stock = 0;

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
      { unit: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (page - 1) * limit;
  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate("category", "name slug")
      .populate("store", "name slug")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    products: products.map(enrichProduct),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function createManagerProduct(storeId, payload) {
  const categoryDoc = await Category.findOne({
    _id: payload.category,
    isActive: true,
  }).lean();
  if (!categoryDoc) {
    throw new AppError("Selected category does not exist or is inactive", 400);
  }

  const slug = await generateUniqueProductSlug(storeId, payload.name);

  // Store is strictly forced from authenticated manager's assigned store
  const product = await Product.create({
    store: storeId,
    category: payload.category,
    name: payload.name,
    slug,
    description: payload.description,
    image: payload.image,
    unit: payload.unit,
    price: payload.price,
    discountPrice: payload.discountPrice ?? null,
    stock: payload.stock,
    isFeatured: payload.isFeatured ?? false,
    isActive: payload.isActive ?? true,
  });

  const populated = await Product.findById(product._id)
    .populate("category", "name slug")
    .populate("store", "name slug")
    .lean();

  return enrichProduct(populated);
}

export async function updateManagerProduct(storeId, productId, payload) {
  const product = await Product.findOne({ _id: productId, store: storeId });
  if (!product) {
    throw new AppError("Product not found in your store", 404);
  }

  if (payload.category !== undefined) {
    const categoryExists = await Category.exists({
      _id: payload.category,
      isActive: true,
    });
    if (!categoryExists) {
      throw new AppError("Selected category does not exist or is inactive", 400);
    }
    product.category = payload.category;
  }

  const nextPrice = payload.price !== undefined ? payload.price : product.price;
  const nextDiscount =
    payload.discountPrice !== undefined
      ? payload.discountPrice
      : product.discountPrice;

  if (nextDiscount !== null && nextDiscount >= nextPrice) {
    throw new AppError("Discount price must be less than regular price", 400);
  }

  if (payload.name !== undefined && payload.name !== product.name) {
    product.name = payload.name;
    product.slug = await generateUniqueProductSlug(storeId, payload.name, product._id);
  }
  if (payload.description !== undefined) product.description = payload.description;
  if (payload.image !== undefined) product.image = payload.image;
  if (payload.unit !== undefined) product.unit = payload.unit;
  if (payload.price !== undefined) product.price = payload.price;
  if (payload.discountPrice !== undefined) product.discountPrice = payload.discountPrice;
  if (payload.stock !== undefined) product.stock = payload.stock;
  if (payload.isFeatured !== undefined) product.isFeatured = payload.isFeatured;
  if (payload.isActive !== undefined) product.isActive = payload.isActive;

  await product.save();

  const populated = await Product.findById(product._id)
    .populate("category", "name slug")
    .populate("store", "name slug")
    .lean();

  return enrichProduct(populated);
}

export async function deleteManagerProduct(storeId, productId) {
  const product = await Product.findOne({ _id: productId, store: storeId });
  if (!product) {
    throw new AppError("Product not found in your store", 404);
  }

  const referencedInOrders = await Order.exists({ "items.product": product._id });
  if (referencedInOrders) {
    product.isActive = false;
    await product.save();
    return {
      id: String(product._id),
      deleted: true,
      mode: "soft",
      message: "Product had order history and was deactivated instead of hard-deleted.",
    };
  }

  await Product.deleteOne({ _id: product._id, store: storeId });
  return { id: String(product._id), deleted: true, mode: "hard" };
}

async function resolveEntityId(Model, value) {
  if (!value) return null;
  if (mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  const doc = await Model.findOne({ slug: value.toLowerCase() })
    .select("_id")
    .lean();
  return doc ? doc._id : new mongoose.Types.ObjectId("000000000000000000000000");
}

export async function searchPublicProducts(query) {
  const {
    search,
    category,
    store,
    minPrice,
    maxPrice,
    inStock,
    discounted,
    featured,
    sort = "newest",
    page = 1,
    limit = 12,
  } = query;

  // Only include active stores
  const activeStores = await Store.find({ isActive: true }).select("_id").lean();
  const activeStoreIds = activeStores.map((s) => s._id);

  if (activeStoreIds.length === 0) {
    return {
      products: [],
      meta: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const matchStage = {
    isActive: true,
    store: { $in: activeStoreIds },
  };

  if (store) {
    const storeId = await resolveEntityId(Store, store);
    const isActiveStore = activeStoreIds.some((id) => String(id) === String(storeId));
    if (!isActiveStore) {
      return {
        products: [],
        meta: { page, limit, total: 0, totalPages: 1 },
      };
    }
    matchStage.store = storeId;
  }

  if (category) {
    matchStage.category = await resolveEntityId(Category, category);
  }

  if (inStock === true) {
    matchStage.stock = { $gt: 0 };
  } else if (inStock === false) {
    matchStage.stock = 0;
  }

  if (typeof featured === "boolean") {
    matchStage.isFeatured = featured;
  }

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    matchStage.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
      { unit: { $regex: escaped, $options: "i" } },
    ];
  }

  const pipeline = [
    { $match: matchStage },
    {
      $addFields: {
        hasDiscount: {
          $and: [
            { $ne: ["$discountPrice", null] },
            { $lt: ["$discountPrice", "$price"] },
          ],
        },
        effectivePrice: {
          $cond: {
            if: {
              $and: [
                { $ne: ["$discountPrice", null] },
                { $lt: ["$discountPrice", "$price"] },
              ],
            },
            then: "$discountPrice",
            else: "$price",
          },
        },
      },
    },
    {
      $addFields: {
        discountPercent: {
          $cond: {
            if: "$hasDiscount",
            then: {
              $round: [
                {
                  $multiply: [
                    { $divide: [{ $subtract: ["$price", "$discountPrice"] }, "$price"] },
                    100,
                  ],
                },
                0,
              ],
            },
            else: 0,
          },
        },
        inStock: { $gt: ["$stock", 0] },
      },
    },
  ];

  const postMatch = {};
  if (discounted === true) postMatch.hasDiscount = true;
  if (discounted === false) postMatch.hasDiscount = false;
  if (minPrice !== undefined || maxPrice !== undefined) {
    postMatch.effectivePrice = {};
    if (minPrice !== undefined) postMatch.effectivePrice.$gte = minPrice;
    if (maxPrice !== undefined) postMatch.effectivePrice.$lte = maxPrice;
  }
  if (Object.keys(postMatch).length > 0) {
    pipeline.push({ $match: postMatch });
  }

  const sortMap = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    price_asc: { effectivePrice: 1, _id: 1 },
    price_desc: { effectivePrice: -1, _id: -1 },
    rating: { ratingAvg: -1, ratingCount: -1, createdAt: -1 },
    discount: { discountPercent: -1, createdAt: -1 },
    name_asc: { name: 1, _id: 1 },
    name_desc: { name: -1, _id: -1 },
  };
  const sortStage = sortMap[sort] || sortMap.newest;
  const skip = (page - 1) * limit;

  pipeline.push({
    $facet: {
      items: [
        { $sort: sortStage },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "stores",
            localField: "store",
            foreignField: "_id",
            as: "store",
            pipeline: [{ $project: { name: 1, slug: 1, address: 1 } }],
          },
        },
        { $unwind: { path: "$store", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "categories",
            localField: "category",
            foreignField: "_id",
            as: "category",
            pipeline: [{ $project: { name: 1, slug: 1, image: 1 } }],
          },
        },
        { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
        { $project: { hasDiscount: 0 } },
      ],
      totalCount: [{ $count: "count" }],
    },
  });

  const [result] = await Product.aggregate(pipeline);
  const products = result?.items || [];
  const total = result?.totalCount?.[0]?.count || 0;

  return {
    products,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getFeaturedProducts({ limit = 8 } = {}) {
  const activeStores = await Store.find({ isActive: true }).select("_id").lean();
  const activeStoreIds = activeStores.map((s) => s._id);
  if (activeStoreIds.length === 0) {
    return [];
  }

  const products = await Product.find({
    isActive: true,
    isFeatured: true,
    store: { $in: activeStoreIds },
    stock: { $gt: 0 },
  })
    .populate("store", "name slug address")
    .populate("category", "name slug image")
    .sort({ ratingAvg: -1, createdAt: -1 })
    .limit(limit)
    .lean();

  return products.map(enrichProduct);
}

export async function getPublicProductById(productId) {
  const product = await Product.findOne({ _id: productId, isActive: true })
    .populate("store", "name slug address contact isActive")
    .populate("category", "name slug image")
    .lean();

  if (!product || !product.store?.isActive) {
    throw new AppError("Product not found", 404);
  }

  return enrichProduct(product);
}
