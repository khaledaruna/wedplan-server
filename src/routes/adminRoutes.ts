
import { Router } from "express";

import {
  getAllAdminServices,
  getPendingServices,
  approveService,
  rejectService,
} from "../controllers/adminController.js";

import {
  authenticate,
  requireRole,
} from "../middleware/authenticate.js";

const router = Router();

// Every admin endpoint requires an authenticated admin.
router.use(authenticate, requireRole("admin"));

// Admin: View all services.
router.get("/services", getAllAdminServices);

// Admin: View pending services.
router.get("/services/pending", getPendingServices);

// Admin: Approve a pending service.
router.patch("/services/:id/approve", approveService);

// Admin: Reject a pending service.
router.patch("/services/:id/reject", rejectService);

export default router;
