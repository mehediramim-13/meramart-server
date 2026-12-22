import { Category, Product } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { slugify } from "../utils/slugify.js";

async function generateUniqueCategorySlug(name, excludeId = null) {
  const base = slugify(name) || "category";
  let candidate = base;
  let counter = 1;
  while (true) {
    const query = { slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Category.exists(query);
    if (!exists) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

export async function listPublicCategories() {
  return Category.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function listAdminCategories() {
  return Category.find({}).sort({ createdAt: -1 }).lean();
}

export async function createCategory(payload) {
  const slug = await generateUniqueCategorySlug(payload.name);
  const category = await Category.create({
    name: payload.name,
    slug,
    description: payload.description || "",
    image: payload.image || "",
    isActive: payload.isActive ?? true,
  });
  return category.toObject();
}

export async function updateCategory(categoryId, payload) {
  const category = await Category.findById(categoryId);
  if (!category) {
    throw new AppError("Category not found", 404);
  }

  if (payload.name !== undefined && payload.name !== category.name) {
    category.name = payload.name;
    category.slug = await generateUniqueCategorySlug(payload.name, category._id);
  }
  if (payload.description !== undefined) category.description = payload.description;
  if (payload.image !== undefined) category.image = payload.image;
  if (payload.isActive !== undefined) category.isActive = payload.isActive;

  await category.save();
  return category.toObject();
}

export async function deleteCategory(categoryId) {
  const category = await Category.findById(categoryId).lean();
  if (!category) {
    throw new AppError("Category not found", 404);
  }

  const hasProducts = await Product.exists({ category: categoryId });
  if (hasProducts) {
    throw new AppError(
      "Cannot delete a category that has products assigned. Deactivate it instead.",
      409
    );
  }

  await Category.findByIdAndDelete(categoryId);
  return { id: String(categoryId), deleted: true };
}
