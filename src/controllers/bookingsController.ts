import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { COLLECTIONS } from "../config/collections.js";
import type { Booking } from "../types/booking.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

function parseObjectIdParam(rawId: string | string[] | undefined): ObjectId | null {
  const value = Array.isArray(rawId) ? rawId[0] : rawId;
  if (typeof value !== "string" || !OBJECT_ID_REGEX.test(value)) {
    return null;
  }
  return new ObjectId(value);
}

export const createBooking = async (req: Request, res: Response) => {
  try {
    // 1. Verify authenticated customer.
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const customerId = req.auth.userId;

    // 2. Read booking information from request body.
    const {
      serviceId,
      eventDate,
      eventLocation,
      message,
    } = req.body ?? {};

    // 3. Validate service ID.
    if (
      typeof serviceId !== "string" ||
      !OBJECT_ID_REGEX.test(serviceId)
    ) {
      res.status(400).json({
        success: false,
        message: "A valid service ID is required.",
      });
      return;
    }

    // 4. Validate event date.
    if (typeof eventDate !== "string" || !eventDate.trim()) {
      res.status(400).json({
        success: false,
        message: "Event date is required.",
      });
      return;
    }

    const parsedEventDate = new Date(eventDate);

    if (Number.isNaN(parsedEventDate.getTime())) {
      res.status(400).json({
        success: false,
        message: "Invalid event date.",
      });
      return;
    }

    // 5. Validate event location and message.
    if (
      typeof eventLocation !== "string" ||
      !eventLocation.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Event location is required.",
      });
      return;
    }

    if (
      message !== undefined &&
      typeof message !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Message must be text.",
      });
      return;
    }

    // 6. Connect to MongoDB.
    const db = await connectDB();

    const servicesCollection = db.collection("services");
    const bookingsCollection = db.collection<Booking>(
      COLLECTIONS.BOOKINGS,
    );

    const serviceObjectId = new ObjectId(serviceId);

    // 7. Find an approved and active service.
    const service = await servicesCollection.findOne({
      _id: serviceObjectId,
      status: "approved",
      isActive: true,
    });

    if (!service) {
      res.status(404).json({
        success: false,
        message: "Service not found or unavailable.",
      });
      return;
    }

    // 8. Prevent vendors from booking their own services.
    if (service.vendorId === customerId) {
      res.status(403).json({
        success: false,
        message: "You cannot book your own service.",
      });
      return;
    }

    // 9. Prevent duplicate active bookings.
    const existingBooking = await bookingsCollection.findOne({
      serviceId: serviceObjectId,
      customerId,
      eventDate: parsedEventDate,
      status: {
        $in: ["pending", "accepted"],
      },
    });

    if (existingBooking) {
      res.status(409).json({
        success: false,
        message: "You already have an active booking for this service and event date.",
      });
      return;
    }

    // 10. Prepare booking data using trusted server values.
    const now = new Date();

    const booking: Booking = {
      serviceId: serviceObjectId,
      vendorId: service.vendorId,
      customerId,
      eventDate: parsedEventDate,
      eventLocation: eventLocation.trim(),
      message: typeof message === "string" ? message.trim() : "",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    // 11. Save booking in MongoDB.
    const result = await bookingsCollection.insertOne(booking);

    res.status(201).json({
      success: true,
      message: "Booking request submitted successfully.",
      data: {
        ...booking,
        _id: result.insertedId,
      },
    });
  } catch (error) {
    console.error("Create booking error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create booking.",
    });
  }
};

export const getMyBookings = async (req: Request, res: Response) => {
  try {
    // 1. Verify authenticated customer.
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    // 2. Get the customer ID from the verified JWT.
    const customerId = req.auth.userId;

    // 3. Connect to MongoDB.
    const db = await connectDB();

    const bookingsCollection = db.collection<Booking>(
      COLLECTIONS.BOOKINGS,
    );

    // 4. Retrieve only this customer's bookings.
    const bookings = await bookingsCollection
      .aggregate([
        {
          $match: {
            customerId,
          },
        },
        {
          $sort: {
            createdAt: -1,
          },
        },
        {
          $lookup: {
            from: "services",
            localField: "serviceId",
            foreignField: "_id",
            as: "service",
          },
        },
        {
          $unwind: {
            path: "$service",
            preserveNullAndEmptyArrays: true,
          },
        },
      ])
      .toArray();

    // 5. Return the customer's bookings.
    res.status(200).json({
      success: true,
      message: "Your bookings retrieved successfully.",
      data: bookings,
    });
  } catch (error) {
    console.error("Get customer bookings error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve your bookings.",
    });
  }
};

export const cancelBooking = async (req: Request, res: Response) => {
  try {
    // 1. Verify authenticated customer.
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const customerId = req.auth.userId;
    const bookingObjectId = parseObjectIdParam(req.params.id);

    // 2. Validate booking ID.
    if (!bookingObjectId) {
      res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
      return;
    }

    // 3. Connect to MongoDB.
    const db = await connectDB();

    const bookingsCollection = db.collection<Booking>(
      COLLECTIONS.BOOKINGS,
    );

    // 4. Cancel only the customer's own pending booking.
    const result = await bookingsCollection.updateOne(
      {
        _id: bookingObjectId,
        customerId,
        status: "pending",
      },
      {
        $set: {
          status: "cancelled",
          updatedAt: new Date(),
        },
      },
    );

    // 5. Handle unsuccessful cancellation.
    if (result.matchedCount === 0) {
      const booking = await bookingsCollection.findOne({
        _id: bookingObjectId,
        customerId,
      });

      if (!booking) {
        res.status(404).json({
          success: false,
          message: "Booking not found.",
        });
        return;
      }

      res.status(409).json({
        success: false,
        message: "Only pending bookings can be cancelled.",
      });
      return;
    }

    // 6. Return successful response.
    res.status(200).json({
      success: true,
      message: "Booking cancelled successfully.",
    });
  } catch (error) {
    console.error("Cancel booking error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to cancel booking.",
    });
  }
};

export const getVendorBookings = async (
  req: Request,
  res: Response,
) => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const vendorId = req.auth.userId;

    const db = await connectDB();

    const bookingsCollection = db.collection<Booking>(
      COLLECTIONS.BOOKINGS,
    );

    const bookings = await bookingsCollection
      .aggregate([
        {
          $match: {
            vendorId,
          },
        },
        {
          $sort: {
            createdAt: -1,
          },
        },
        {
          $lookup: {
            from: "services",
            localField: "serviceId",
            foreignField: "_id",
            as: "service",
          },
        },
        {
          $unwind: {
            path: "$service",
            preserveNullAndEmptyArrays: true,
          },
        },
      ])
      .toArray();

    res.status(200).json({
      success: true,
      message: "Vendor bookings retrieved successfully.",
      data: bookings,
    });
  } catch (error) {
    console.error("Get vendor bookings error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve vendor bookings.",
    });
  }
};

export const updateBookingStatus = async (
  req: Request,
  res: Response,
) => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const vendorId = req.auth.userId;
    const bookingObjectId = parseObjectIdParam(req.params.id);
    const { status } = req.body ?? {};

    if (!bookingObjectId) {
      res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
      return;
    }

    if (status !== "accepted" && status !== "rejected") {
      res.status(400).json({
        success: false,
        message: "Invalid booking status.",
      });
      return;
    }

    const db = await connectDB();

    const bookingsCollection = db.collection<Booking>(
      COLLECTIONS.BOOKINGS,
    );

    const result = await bookingsCollection.updateOne(
      {
        _id: bookingObjectId,
        vendorId,
        status: "pending",
      },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      },
    );

    if (result.matchedCount === 0) {
      const booking = await bookingsCollection.findOne({
        _id: bookingObjectId,
        vendorId,
      });

      if (!booking) {
        res.status(404).json({
          success: false,
          message: "Booking not found.",
        });
        return;
      }

      res.status(409).json({
        success: false,
        message: "Only pending bookings can be updated.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Booking ${status} successfully.`,
    });
  } catch (error) {
    console.error("Update booking status error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update booking status.",
    });
  }
};
