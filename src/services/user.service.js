import { User } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { ROLES } from "../utils/constants.js";

export async function updateOwnProfile(userId, payload) {
  const allowedUpdates = {};
  if (payload.name !== undefined) allowedUpdates.name = payload.name;
  if (payload.phone !== undefined) allowedUpdates.phone = payload.phone;
  if (payload.address !== undefined) allowedUpdates.address = payload.address;
  if (payload.image !== undefined) allowedUpdates.image = payload.image;

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("User not found", 404);
  }

  return {
    id: String(updated._id),
    name: updated.name,
    email: updated.email,
    image: updated.image || "",
    phone: updated.phone || "",
    address: updated.address || "",
    role: updated.role,
    isActive: updated.isActive !== false,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
  };
}

export async function listAdminUsers({ role, isActive, search, page = 1, limit = 20 }) {
  const filter = {};
  if (role) filter.role = role;
  if (typeof isActive === "boolean") filter.isActive = isActive;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map((u) => ({
      id: String(u._id),
      _id: u._id,
      name: u.name,
      email: u.email,
      image: u.image || "",
      phone: u.phone || "",
      address: u.address || "",
      role: u.role,
      isActive: u.isActive !== false,
      emailVerified: Boolean(u.emailVerified),
      createdAt: u.createdAt,
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function listAdminManagers() {
  return User.aggregate([
    { $match: { role: ROLES.MANAGER } },
    {
      $lookup: {
        from: "stores",
        localField: "_id",
        foreignField: "manager",
        as: "assignedStore",
      },
    },
    {
      $unwind: {
        path: "$assignedStore",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 1,
        id: { $toString: "$_id" },
        name: 1,
        email: 1,
        phone: { $ifNull: ["$phone", ""] },
        image: { $ifNull: ["$image", ""] },
        role: 1,
        isActive: { $ifNull: ["$isActive", true] },
        createdAt: 1,
        store: {
          $cond: {
            if: { $ifNull: ["$assignedStore._id", false] },
            then: {
              _id: "$assignedStore._id",
              name: "$assignedStore.name",
              slug: "$assignedStore.slug",
              isActive: "$assignedStore.isActive",
            },
            else: null,
          },
        },
      },
    },
    { $sort: { createdAt: -1 } },
  ]);
}

export async function updateUserStatus(targetUserId, isActive, actingAdminId) {
  if (String(targetUserId) === String(actingAdminId) && isActive === false) {
    throw new AppError("You cannot deactivate your own admin account", 400);
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { isActive } },
    { new: true }
  ).lean();

  if (!user) {
    throw new AppError("User not found", 404);
  }

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive !== false,
  };
}
