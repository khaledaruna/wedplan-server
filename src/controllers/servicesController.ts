
import type { Request, Response } from "express";
import { connectDB } from "../config/db.js";
import { COLLECTIONS } from "../config/collections.js";

export const getAllServices = async (
  _req: Request,
  res: Response
) => {
  try {
    const db = await connectDB();

    const services = await db
      .collection(COLLECTIONS.SERVICES)
      .find({
        status: "approved",
        isActive: true,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Services retrieved successfully",
      data: services,
    });
  } catch (error) {
    console.error("Get services error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve services",
    });
  }
};
