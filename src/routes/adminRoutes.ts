import { Router } from "express";

import {
  getAllAdminServices,
  getPendingServices,
  approveService,
  rejectService,
  getAllAdminUsers,
  updateUserBlockStatus,
  getAllAdminTransactions,
} from "../controllers/adminController.js";

import {
  authenticate,
  requireRole,
} from "../middleware/authenticate.js";

const router = Router();

// All admin endpoints require an authenticated admin.
router.use(authenticate, requireRole("admin"));

// Service management.
router.get("/services", getAllAdminServices);
router.get("/services/pending", getPendingServices);
router.patch("/services/:id/approve", approveService);
router.patch("/services/:id/reject", rejectService);

// User management.
router.get("/users", getAllAdminUsers);
router.patch("/users/:id/status", updateUserBlockStatus);
// Payment transaction management.
router.get("/transactions", getAllAdminTransactions);
export default router;
