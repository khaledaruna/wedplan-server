import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { COLLECTIONS } from "../config/collections.js";
import type { Service } from "../types/service.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const getServiceId = (
  rawId: string | string[] | undefined,
): ObjectId | null => {
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  if (typeof id !== "string" || !OBJECT_ID_REGEX.test(id)) {
    return null;
  }

  return new ObjectId(id);
};

// Admin: Get all services.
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

// Admin: Get pending services.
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
      message: "Failed to retrieve services.",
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
      { _id: serviceId, status: "pending" },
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

export const approveService = async (
  req: Request,
  res: Response,
) => {
  await reviewService(req, res, "approved");
};

export const rejectService = async (
  req: Request,
  res: Response,
) => {
  await reviewService(req, res, "rejected");
};

// Admin: List customers and vendors.
export const getAllAdminUsers = async (
  _req: Request,
  res: Response,
) => {
  try {
    const db = await connectDB();

    const users = await db
      .collection("user")
      .find(
        { role: { $in: ["customer", "vendor"] } },
        {
          projection: {
            name: 1,
            email: 1,
            role: 1,
            image: 1,
            isBlocked: 1,
            createdAt: 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .toArray();

    const data = users.map((user) => ({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      image: user.image ?? null,
      isBlocked: user.isBlocked === true,
      createdAt: user.createdAt ?? null,
    }));

    res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data,
    });
  } catch (error) {
    console.error("Admin get users error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve users.",
    });
  }
};

// Admin: Block or unblock a customer/vendor.
export const updateUserBlockStatus = async (
  req: Request,
  res: Response,
) => {
  try {
    const userId = req.params.id;
    const { isBlocked } = req.body;

    if (typeof userId !== "string" || !userId.trim()) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
      return;
    }

    if (typeof isBlocked !== "boolean") {
      res.status(400).json({
        success: false,
        message: "isBlocked must be true or false.",
      });
      return;
    }

    if (userId === req.auth?.userId) {
      res.status(403).json({
        success: false,
        message: "You cannot block your own account.",
      });
      return;
    }

    const db = await connectDB();
    const usersCollection = db.collection<{
      _id: string | ObjectId;
      role: string;
      isBlocked?: boolean;
    }>("user");

    const userFilter = ObjectId.isValid(userId)
      ? { $or: [{ _id: userId }, { _id: new ObjectId(userId) }] }
      : { _id: userId };

    const targetUser = await usersCollection.findOne(userFilter);

    if (!targetUser) {
      res.status(404).json({
        success: false,
        message: "User not found.",
      });
      return;
    }

    if (!["customer", "vendor"].includes(targetUser.role)) {
      res.status(403).json({
        success: false,
        message: "Admin accounts cannot be blocked through this endpoint.",
      });
      return;
    }

    await usersCollection.updateOne(
      userFilter,
      { $set: { isBlocked } },
    );

    res.status(200).json({
      success: true,
      message: `User ${isBlocked ? "blocked" : "unblocked"} successfully.`,
      data: {
        id: userId,
        isBlocked,
      },
    });
  } catch (error) {
    console.error("Admin update user status error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update user status.",
    });
  }
};
// Admin: Retrieve subscription payment transactions.
export const getAllAdminTransactions = async (
  _req: Request,
  res: Response,
) => {
  try {
    const db = await connectDB();

    const transactions = await db
      .collection(COLLECTIONS.TRANSACTIONS)
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    const data = transactions.map((transaction) => ({
      id: String(transaction._id),
      userId: transaction.userId,
      customerEmail: transaction.customerEmail ?? null,
      amount: transaction.amount,
      currency: transaction.currency,
      status: transaction.status,
      stripeCheckoutSessionId: transaction.stripeCheckoutSessionId,
      stripeSubscriptionId: transaction.stripeSubscriptionId,
      createdAt: transaction.createdAt,
    }));

    res.status(200).json({
      success: true,
      message: "Transactions retrieved successfully.",
      data,
    });
  } catch (error) {
    console.error("Admin get transactions error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve transactions.",
    });
  }
};