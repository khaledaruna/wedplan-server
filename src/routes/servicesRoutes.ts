import { Router } from "express";

import {
  getAllServices,
  getServiceById,
  createService,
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

// Public: Get one service by ID.
router.get("/:id", getServiceById);

export default router;