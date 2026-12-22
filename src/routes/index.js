import { Router } from "express";
import { getDbStatus } from "../config/db.js";
import { ensureDB } from "../middleware/db.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import userRoutes from "./user.routes.js";
import catalogRoutes from "./catalog.routes.js";
import cartRoutes from "./cart.routes.js";
import orderRoutes from "./order.routes.js";
import paymentRoutes from "./payment.routes.js";
import managerRoutes from "./manager.routes.js";
import uploadRoutes from "./upload.routes.js";
import adminRoutes from "./admin.routes.js";
import wishlistRoutes from "./wishlist.routes.js";
import couponRoutes from "./coupon.routes.js";
import aiRoutes from "./ai.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  return sendSuccess(res, {
    data: {
      status: "ok",
      service: "MeraMart API",
      database: getDbStatus(),
      timestamp: new Date().toISOString(),
    },
    meta: null,
  });
});

router.use("/users", ensureDB, userRoutes);
router.use("/", catalogRoutes);
router.use("/cart", ensureDB, cartRoutes);
router.use("/orders", ensureDB, orderRoutes);
router.use("/payments", ensureDB, paymentRoutes);
router.use("/manager", ensureDB, managerRoutes);
router.use("/uploads", ensureDB, uploadRoutes);
router.use("/admin", ensureDB, adminRoutes);
router.use("/wishlist", ensureDB, wishlistRoutes);
router.use("/coupons", ensureDB, couponRoutes);
router.use("/ai", ensureDB, aiRoutes);

export default router;
