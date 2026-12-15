import { Router } from "express";

import {
  getAllServices,
  getServiceById,
  createService,
  getMyServices,
  updateService,
  deleteService,
} from "../controllers/servicesController.js";

import {
  authenticate,
  requireRole,
} from "../middleware/authenticate.js";

const router = Router();

// Public: Get all approved services.
router.get("/", getAllServices);

// Vendor: Create a new service.
router.post(
  "/",
  authenticate,
  requireRole("vendor"),
  createService,
);
// Vendor: Get all services belonging to the logged-in vendor.
router.get(
  "/my-services",
  authenticate,
  requireRole("vendor"),
  getMyServices,
);

// Vendor: Update an owned service.
router.patch(
  "/:id",
  authenticate,
  requireRole("vendor"),
  updateService,
);

// Vendor: Delete an owned service.
router.delete(
  "/:id",
  authenticate,
  requireRole("vendor"),
  deleteService,
);
// Public: Get one service by ID.
router.get("/:id", getServiceById);

export default router;