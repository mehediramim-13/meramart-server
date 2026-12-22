import { Store, User, Order, Product } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { ROLES } from "../utils/constants.js";
import { slugify } from "../utils/slugify.js";

async function generateUniqueStoreSlug(name, excludeId = null) {
  const base = slugify(name) || "store";
  let candidate = base;
  let counter = 1;
  while (true) {
    const query = { slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Store.exists(query);
    if (!exists) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

async function validateManagerAssignment(managerId, currentStoreId = null) {
  if (!managerId) return null;

  const managerUser = await User.findById(managerId).lean();
  if (!managerUser) {
    throw new AppError("Assigned manager user not found", 404);
  }
  if (managerUser.role !== ROLES.MANAGER) {
    throw new AppError("Assigned user must have the 'manager' role", 400);
  }
  if (managerUser.isActive === false) {
    throw new AppError("Cannot assign a deactivated manager to a store", 400);
  }

  const existingStoreQuery = { manager: managerId };
  if (currentStoreId) {
    existingStoreQuery._id = { $ne: currentStoreId };
  }
  const alreadyAssigned = await Store.findOne(existingStoreQuery).lean();
  if (alreadyAssigned) {
    throw new AppError(
      `This manager is already assigned to store "${alreadyAssigned.name}"`,
      409
    );
  }

  return managerUser._id;
}

export async function listPublicStores() {
  return Store.find({ isActive: true })
    .populate("manager", "name email phone image")
    .sort({ name: 1 })
    .lean();
}

export async function listAdminStores({ page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const [stores, total] = await Promise.all([
    Store.find({})
      .populate("manager", "name email phone isActive")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Store.countDocuments({}),
  ]);

  return {
    stores,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function createStore(payload) {
  const managerId = await validateManagerAssignment(payload.manager);
  const slug = await generateUniqueStoreSlug(payload.name);

  const store = await Store.create({
    name: payload.name,
    slug,
    address: payload.address,
    contact: {
      phone: payload.contact.phone,
      email: payload.contact.email || "",
    },
    manager: managerId,
    isActive: payload.isActive ?? true,
  });

  return Store.findById(store._id)
    .populate("manager", "name email phone isActive")
    .lean();
}

export async function updateStore(storeId, payload) {
  const store = await Store.findById(storeId);
  if (!store) {
    throw new AppError("Store not found", 404);
  }

  if (payload.name !== undefined && payload.name !== store.name) {
    store.name = payload.name;
    store.slug = await generateUniqueStoreSlug(payload.name, store._id);
  }
  if (payload.address !== undefined) store.address = payload.address;
  if (payload.contact !== undefined) {
    store.contact = {
      phone: payload.contact.phone ?? store.contact.phone,
      email: payload.contact.email ?? store.contact.email,
    };
  }
  if (payload.manager !== undefined) {
    store.manager = await validateManagerAssignment(payload.manager, store._id);
  }
  if (payload.isActive !== undefined) store.isActive = payload.isActive;

  await store.save();

  return Store.findById(store._id)
    .populate("manager", "name email phone isActive")
    .lean();
}

export async function deleteStore(storeId) {
  const store = await Store.findById(storeId).lean();
  if (!store) {
    throw new AppError("Store not found", 404);
  }

  const [hasOrders, hasProducts] = await Promise.all([
    Order.exists({ store: storeId }),
    Product.exists({ store: storeId }),
  ]);

  if (hasOrders || hasProducts) {
    throw new AppError(
      "Cannot delete a store that has products or orders. Deactivate it instead.",
      409
    );
  }

  await Store.findByIdAndDelete(storeId);
  return { id: String(storeId), deleted: true };
}
