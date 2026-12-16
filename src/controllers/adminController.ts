
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { COLLECTIONS } from "../config/collections.js";
import type { Service } from "../types/service.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

// Helper: validate MongoDB service ID.
const getServiceId = (
  rawId: string | string[] | undefined,
): ObjectId | null => {
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  if (typeof id !== "string" || !OBJECT_ID_REGEX.test(id)) {
    return null;
  }

  return new ObjectId(id);
};

// 1. Admin: Get all services.
export const getAllAdminServices = async (
  _req: Request,
  res: Response,
) => {
  try {
    const db = await connectDB();

    const services = await db
      .collection<Service>(COLLECTIONS.SERVICES)
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "All services retrieved successfully.",
      data: services,
    });
  } catch (error) {
    console.error("Admin get all services error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve services.",
    });
  }
};

// 2. Admin: Get pending services.
export const getPendingServices = async (
  _req: Request,
  res: Response,
) => {
  try {
    const db = await connectDB();

    const services = await db
      .collection<Service>(COLLECTIONS.SERVICES)
      .find({ status: "pending" })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Pending services retrieved successfully.",
      data: services,
    });
  } catch (error) {
    console.error("Admin get pending services error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve pending services.",
    });
  }
};

// Shared function: approve or reject a pending service.
const reviewService = async (
  req: Request,
  res: Response,
  status: "approved" | "rejected",
) => {
  try {
    const serviceId = getServiceId(req.params.id);

    if (!serviceId) {
      res.status(400).json({
        success: false,
        message: "Invalid service ID.",
      });
      return;
    }

    const db = await connectDB();

    const servicesCollection = db.collection<Service>(
      COLLECTIONS.SERVICES,
    );

    const result = await servicesCollection.updateOne(
      {
        _id: serviceId,
        status: "pending",
      },
      {
        $set: {
          status,
          isActive: status === "approved",
          reviewedAt: new Date(),
        },
      },
    );

    if (result.matchedCount === 0) {
      const service = await servicesCollection.findOne({
        _id: serviceId,
      });

      if (!service) {
        res.status(404).json({
          success: false,
          message: "Service not found.",
        });
        return;
      }

      res.status(409).json({
        success: false,
        message: "Only pending services can be reviewed.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Service ${status} successfully.`,
    });
  } catch (error) {
    console.error(`Admin ${status} service error:`, error);

    res.status(500).json({
      success: false,
      message: `Failed to ${status === "approved" ? "approve" : "reject"} service.`,
    });
  }
};

// 3. Admin: Approve a pending service.
export const approveService = async (
  req: Request,
  res: Response,
) => {
  await reviewService(req, res, "approved");
};

// 4. Admin: Reject a pending service.
export const rejectService = async (
  req: Request,
  res: Response,
) => {
  await reviewService(req, res, "rejected");
};
