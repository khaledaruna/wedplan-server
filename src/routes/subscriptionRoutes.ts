
import { Router } from "express";
import {
  createPremiumCheckout,
  getSubscriptionStatus,
} from "../controllers/subscriptionController.js";

import {
  authenticate,
  requireRole,
} from "../middleware/authenticate.js";

const router = Router();

router.use(authenticate, requireRole("vendor"));

router.post("/checkout", createPremiumCheckout);
router.get("/status", getSubscriptionStatus);

export default router;
