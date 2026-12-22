import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    image: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    price: {
      type: Number,
      required: true,
      min: 0.01,
    },
    discountPrice: {
      type: Number,
      default: null,
      min: 0.01,
      validate: {
        validator(val) {
          if (val === null || val === undefined) return true;
          return val < this.price;
        },
        message: "Discount price must be less than regular price",
      },
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Stock must be an integer",
      },
    },
    ratingAvg: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },
    ratingCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Weighted full-text index for product search & AI assistant matching
productSchema.index(
  { name: "text", description: "text", unit: "text" },
  { weights: { name: 10, description: 3, unit: 2 }, name: "product_text_idx" }
);

productSchema.index({ store: 1, slug: 1 }, { unique: true });
productSchema.index({ store: 1, isActive: 1, createdAt: -1 });
productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ price: 1 });
productSchema.index({ discountPrice: 1 });
productSchema.index({ stock: 1 });
productSchema.index({ ratingAvg: -1 });
productSchema.index({ isFeatured: 1, isActive: 1 });

export const Product = mongoose.models.Product || mongoose.model("Product", productSchema);
