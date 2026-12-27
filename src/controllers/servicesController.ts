import type { Request, Response } from "express";
import { ObjectId, type Document, type Filter } from "mongodb";
import { connectDB } from "../config/db.js";
import type { Service } from "../types/service.js";
import { COLLECTIONS } from "../config/collections.js";

// 1. GET all approved services

interface PublicVendor {
  _id: string | ObjectId;
  name?: string;
  image?: string | null;
}

export const getAllServices = async (req: Request, res: Response) => {
  try {
    const db = await connectDB();

    const services = await db
      .collection<Service>(COLLECTIONS.SERVICES)
      .find({ status: "approved", isActive: true })
      .toArray();

    const vendorIds = [
      ...new Set(services.map((service) => service.vendorId)),
    ];

    const objectIdVendorIds = vendorIds
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));

    const vendors =
      vendorIds.length > 0
        ? await db
            .collection<PublicVendor>("user")
            .find(
              {
                $or: [
                  { _id: { $in: vendorIds } },
                  { _id: { $in: objectIdVendorIds } },
                ],
              },
              {
                projection: { name: 1, image: 1 },
              },
            )
            .toArray()
        : [];

    const vendorMap = new Map(
      vendors.map((vendor) => [
        String(vendor._id),
        {
          name: vendor.name || "Wedding Professional",
          image: vendor.image || null,
        },
      ]),
    );

    const servicesWithVendors = services.map((service) => ({
      ...service,
      vendor: vendorMap.get(service.vendorId) || {
        name: "Wedding Professional",
        image: null,
      },
    }));

    res.status(200).json({
      success: true,
      message: "Services retrieved successfully",
      data: servicesWithVendors,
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
    const service = await db.collection<Service>(COLLECTIONS.SERVICES).findOne({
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
    const servicesCollection = db.collection<Service>(COLLECTIONS.SERVICES);

    // Read the subscription directly from the trusted database.
    const userFilter: Filter<Document> = ObjectId.isValid(req.auth.userId)
      ? {
          $or: [
            { _id: req.auth.userId as unknown as ObjectId },
            { _id: new ObjectId(req.auth.userId) },
          ],
        }
      : { _id: req.auth.userId as unknown as ObjectId };

    const vendor = await db.collection("user").findOne(userFilter, {
      projection: { subscription: 1 },
    });

    const isPremium =
      vendor?.subscription?.plan === "premium" &&
      ["active", "trialing"].includes(vendor.subscription.status);

    // Count active services.
    const activeServiceCount = await servicesCollection.countDocuments({
      vendorId: req.auth.userId,
      isActive: true,
      status: { $in: ["pending", "approved"] },
    });

    // Only Free vendors have the 3-service limit.
    if (!isPremium && activeServiceCount >= 3) {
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

// 4. GET services belonging to the logged-in vendor.
export const getMyServices = async (req: Request, res: Response) => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const db = await connectDB();
    const services = await db
      .collection<Service>(COLLECTIONS.SERVICES)
      .find({
        vendorId: req.auth.userId,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Your services retrieved successfully.",
      data: services,
    });
  } catch (error) {
    console.error("Get vendor services error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve your services.",
    });
  }
};

// 5. UPDATE a service owned by the logged-in vendor.
export const updateService = async (req: Request, res: Response) => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const { id } = req.params;

    if (typeof id !== "string" || !/^[0-9a-fA-F]{24}$/.test(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid service ID.",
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
    const result = await db
      .collection<Service>(COLLECTIONS.SERVICES)
      .updateOne(
        {
          _id: new ObjectId(id),
          vendorId: req.auth.userId,
        },
        {
          $set: {
            serviceName: serviceName.trim(),
            category: category.trim(),
            description: description.trim(),
            price,
            location: location.trim(),
            images: images.map((image: string) => image.trim()),
            status: "pending", // Reset status to pending for re-approval.
          },
        },
      );

    if (result.matchedCount === 0) {
      res.status(404).json({
        success: false,
        message: "Service not found or you do not own this service.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Service updated successfully.",
    });
  } catch (error) {
    console.error("Update service error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update service.",
    });
  }
};

// 6. DELETE a service owned by the logged-in vendor.
export const deleteService = async (req: Request, res: Response) => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const { id } = req.params;

    if (typeof id !== "string" || !/^[0-9a-fA-F]{24}$/.test(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid service ID.",
      });
      return;
    }

    const db = await connectDB();
    const result = await db
      .collection<Service>(COLLECTIONS.SERVICES)
      .deleteOne({
        _id: new ObjectId(id),
        vendorId: req.auth.userId,
      });

    if (result.deletedCount === 0) {
      res.status(404).json({
        success: false,
        message: "Service not found or you do not own this service.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Service deleted successfully.",
    });
  } catch (error) {
    console.error("Delete service error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete service.",
    });
  }
};