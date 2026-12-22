import mongoose from "mongoose";

const storeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    contact: {
      phone: {
        type: String,
        required: true,
        trim: true,
        maxlength: 30,
      },
      email: {
        type: String,
        default: "",
        lowercase: true,
        trim: true,
      },
    },
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Each assigned manager owns at most one store; multiple unassigned stores (manager: null) are allowed
storeSchema.index(
  { manager: 1 },
  {
    unique: true,
    partialFilterExpression: { manager: { $type: "objectId" } },
  }
);
storeSchema.index({ isActive: 1, name: 1 });

export const Store = mongoose.models.Store || mongoose.model("Store", storeSchema);
