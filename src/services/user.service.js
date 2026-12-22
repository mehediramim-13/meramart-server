import { User } from "../models/index.js";
import { AppError } from "../utils/appError.js";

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
