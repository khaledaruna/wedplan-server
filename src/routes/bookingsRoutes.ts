import { Router } from "express";

import {
  createBooking,
  getMyBookings,
  cancelBooking,
  getVendorBookings,
  updateBookingStatus,
} from "../controllers/bookingsController.js";

import {
  authenticate,
  requireRole,
} from "../middleware/authenticate.js";

const router = Router();

// Customer: Get my bookings.
router.get(
  "/my-bookings",
  authenticate,
  requireRole("customer"),
  getMyBookings,
);

// Vendor: Get bookings received for my services.
router.get(
  "/vendor",
  authenticate,
  requireRole("vendor"),
  getVendorBookings,
);

// Vendor: Accept a pending booking.
router.patch(
  "/:id/accept",
  authenticate,
  requireRole("vendor"),
  (req, _res, next) => {
    req.body = { ...req.body, status: "accepted" };
    next();
  },
  updateBookingStatus,
);

// Vendor: Reject a pending booking.
router.patch(
  "/:id/reject",
  authenticate,
  requireRole("vendor"),
  (req, _res, next) => {
    req.body = { ...req.body, status: "rejected" };
    next();
  },
  updateBookingStatus,
);

// Customer: Cancel a pending booking.
router.patch(
  "/:id/cancel",
  authenticate,
  requireRole("customer"),
  cancelBooking,
);

// Customer: Create a booking.
router.post(
  "/",
  authenticate,
  requireRole("customer"),
  createBooking,
);

export default router;