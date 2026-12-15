import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import type { Service } from "../types/service.js";
import { COLLECTIONS } from "../config/collections.js";
import { authenticate, requireRole } from "../middleware/authenticate.js";
// 1. GET all approved services
export const getAllServices = async (req: Request, res: Response) => {
  try {
    const db = await connectDB();
    const services = await db
      .collection("services")
      .find({ status: "approved", isActive: true })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Services retrieved successfully",
      data: services,
    });
  } catch (error) {
    console.error("Get all services error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve services",
    });
  }
};

// 2. GET one service by ID
export const getServiceById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== "string" || !/^[0-9a-fA-F]{24}$/.test(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid service ID",
      });
      return;
    }

    const db = await connectDB();
    const service = await db.collection("services").findOne({
      _id: new ObjectId(id),
      status: "approved",
      isActive: true,
    });

    if (!service) {
      res.status(404).json({
        success: false,
        message: "Service not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Service retrieved successfully",
      data: service,
    });
  } catch (error) {
    console.error("Get service by ID error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve service",
    });
  }
};
// 3. CREATE a service (vendor only)
export const createService = async (req: Request, res: Response) => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const {
      serviceName,
      category,
      description,
      price,
      location,
      images,
    } = req.body ?? {};

    // Validate required fields.
    if (
      typeof serviceName !== "string" ||
      !serviceName.trim() ||
      typeof category !== "string" ||
      !category.trim() ||
      typeof description !== "string" ||
      !description.trim() ||
      typeof location !== "string" ||
      !location.trim() ||
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Array.isArray(images) ||
      !images.every(
        (image: unknown) =>
          typeof image === "string" && image.trim().length > 0,
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide valid service information.",
      });
      return;
    }

    const db = await connectDB();

    const servicesCollection = db.collection<Service>(
      COLLECTIONS.SERVICES,
    );

    // Check the vendor's active service count.
    const activeServiceCount = await servicesCollection.countDocuments({
      vendorId: req.auth.userId,
      isActive: true,
    });

    // Free plan limit: 3 active services.
    if (activeServiceCount >= 3) {
      res.status(403).json({
        success: false,
        message:
          "Your Free plan allows a maximum of 3 active services. Upgrade to Premium for unlimited services.",
      });
      return;
    }

    const newService: Service = {
      vendorId: req.auth.userId,
      serviceName: serviceName.trim(),
      category: category.trim(),
      description: description.trim(),
      price,
      location: location.trim(),
      images: images.map((image: string) => image.trim()),
      status: "pending",
      isActive: true,
      createdAt: new Date(),
    };

    const result = await servicesCollection.insertOne(newService);

    res.status(201).json({
      success: true,
      message: "Service submitted for admin approval.",
      data: {
        ...newService,
        _id: result.insertedId,
      },
    });
  } catch (error) {
    console.error("Create service error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create service.",
    });
  }
};