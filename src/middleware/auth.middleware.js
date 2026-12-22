import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../config/auth.js";
import { connectDB } from "../config/db.js";
import { User, Store } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { ROLES } from "../utils/constants.js";

function normalizeUser(doc) {
  return {
    id: String(doc._id),
    _id: doc._id,
    name: doc.name,
    email: doc.email,
    image: doc.image || "",
    phone: doc.phone || "",
    address: doc.address || "",
    role: doc.role || ROLES.CUSTOMER,
    isActive: doc.isActive !== false,
    emailVerified: Boolean(doc.emailVerified),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function requireAuth(req, _res, next) {
  try {
    await connectDB();
    const auth = await getAuth();
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!sessionData?.user?.id) {
      return next(new AppError("Authentication required. Please sign in.", 401));
    }

    const userDoc = await User.findById(sessionData.user.id).lean();
    if (!userDoc) {
      return next(new AppError("User account not found.", 401));
    }

    if (userDoc.isActive === false) {
      return next(
        new AppError("Your account has been deactivated. Please contact support.", 403)
      );
    }

    req.user = normalizeUser(userDoc);
    req.session = sessionData.session;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    await connectDB();
    const auth = await getAuth();
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (sessionData?.user?.id) {
      const userDoc = await User.findById(sessionData.user.id).lean();
      if (userDoc && userDoc.isActive !== false) {
        req.user = normalizeUser(userDoc);
        req.session = sessionData.session;
      }
    }
    return next();
  } catch {
    return next();
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError("Authentication required.", 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError("You do not have permission to perform this action.", 403)
      );
    }
    return next();
  };
}

/**
 * Resolves the store assigned to the authenticated manager from the database.
 * NEVER reads store ID from request body, query, or params.
 */
export async function attachManagerStore(req, _res, next) {
  try {
    if (!req.user || req.user.role !== ROLES.MANAGER) {
      return next(new AppError("Manager access required.", 403));
    }

    const store = await Store.findOne({ manager: req.user._id }).lean();
    if (!store) {
      return next(
        new AppError(
          "No store is assigned to your manager account yet. Please contact an administrator.",
          403
        )
      );
    }

    if (!store.isActive) {
      return next(
        new AppError("Your assigned store is currently inactive.", 403)
      );
    }

    req.managerStore = store;
    return next();
  } catch (err) {
    return next(err);
  }
}
