import type { Request, Response } from "express";
import { ObjectId, type Filter } from "mongodb";
import { connectDB } from "../config/db.js";

type UserRole = "customer" | "vendor" | "admin";

interface UserProfileDoc {
  _id: string | ObjectId;
  name?: string;
  email?: string;
  image?: string | null;
  role?: UserRole;
  createdAt?: Date | string;
}

interface ProfileUpdate {
  name?: string;
  image?: string | null;
}

function buildUserIdFilter(userId: string): Filter<UserProfileDoc> {
  if (ObjectId.isValid(userId)) {
    return {
      $or: [{ _id: userId }, { _id: new ObjectId(userId) }],
    };
  }

  return { _id: userId };
}

const PROFILE_PROJECTION = {
  name: 1,
  email: 1,
  image: 1,
  role: 1,
  createdAt: 1,
};

// GET the authenticated user's profile.
export const getMyProfile = async (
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

    const db = await connectDB();
    const filter = buildUserIdFilter(req.auth.userId);

    const user = await db
      .collection<UserProfileDoc>("user")
      .findOne(filter, { projection: PROFILE_PROJECTION });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Profile retrieved successfully.",
      data: user,
    });
  } catch (error) {
    console.error("Get profile error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve profile.",
    });
  }
};

// UPDATE the authenticated user's name and profile image.
export const updateMyProfile = async (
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

    const { name, image } = req.body ?? {};
    const updates: ProfileUpdate = {};

    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 80
      ) {
        res.status(400).json({
          success: false,
          message: "Name must contain between 2 and 80 characters.",
        });
        return;
      }

      updates.name = name.trim();
    }

    if (image !== undefined) {
      if (
        image !== null &&
        (typeof image !== "string" ||
          image.trim().length > 2048 ||
          !/^https:\/\/\S+$/i.test(image.trim()))
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid HTTPS profile image URL.",
        });
        return;
      }

      updates.image = image === null ? null : image.trim();
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: "Please provide a name or profile image to update.",
      });
      return;
    }

    const db = await connectDB();
    const filter = buildUserIdFilter(req.auth.userId);
    const usersCollection = db.collection<UserProfileDoc>("user");

    const result = await usersCollection.updateOne(filter, {
      $set: updates,
    });

    if (result.matchedCount === 0) {
      res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
      return;
    }

    const updatedUser = await usersCollection.findOne(filter, {
      projection: PROFILE_PROJECTION,
    });

    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: updatedUser,
    });
  } catch (error) {
    console.error("Update profile error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update profile.",
    });
  }
};