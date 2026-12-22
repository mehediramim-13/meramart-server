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

router.use(ensureDB);

router.use("/users", userRoutes);
router.use("/", catalogRoutes);
router.use("/cart", cartRoutes);
router.use("/orders", orderRoutes);
router.use("/payments", paymentRoutes);
router.use("/manager", managerRoutes);
router.use("/uploads", uploadRoutes);
router.use("/admin", adminRoutes);
router.use("/wishlist", wishlistRoutes);
router.use("/coupons", couponRoutes);
router.use("/ai", aiRoutes);

export default router;
