import type { Request, Response, NextFunction } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import {
  createRemoteJWKSet,
  jwtVerify,
} from "jose";

type UserRole = "customer" | "vendor" | "admin";

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

function getJWKS() {
  const jwksUrl = process.env.AUTH_JWKS_URL;

  if (!jwksUrl) {
    throw new Error("AUTH_JWKS_URL is not configured.");
  }

  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(jwksUrl), {
      timeoutDuration: 15000,
    });
  }

  return jwks;
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        message: "Authentication token is required.",
      });
      return;
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication token is missing.",
      });
      return;
    }

    const issuers = (process.env.AUTH_ISSUER || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    const audiences = (process.env.AUTH_AUDIENCE || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    if (issuers.length === 0 || audiences.length === 0) {
      throw new Error("JWT issuer or audience is not configured.");
    }

    const { payload } = await jwtVerify(token, getJWKS(), {
      issuer: issuers,
      audience: audiences,
      algorithms: ["EdDSA"],
    });

    const userId = payload.sub;
    const email = payload.email;
    const role = payload.role;

    if (
      typeof userId !== "string" ||
      typeof email !== "string" ||
      !["customer", "vendor", "admin"].includes(role as string)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
      return;
    }

    const db = await connectDB();

    const userFilter = ObjectId.isValid(userId)
      ? { $or: [{ _id: userId }, { _id: new ObjectId(userId) }] }
      : { _id: userId };

    const user = await db
      .collection<{ _id: string | ObjectId; isBlocked?: boolean }>("user")
      .findOne(userFilter, { projection: { isBlocked: 1 } });

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account not found.",
      });
      return;
    }

    if (user.isBlocked === true) {
      res.status(403).json({
        success: false,
        message: "Your account has been blocked. Contact the administrator.",
      });
      return;
    }

    req.auth = {
      userId,
      email,
      role: role as UserRole,
    };

    next();
  } catch (error) {
    console.error("Authentication verification failed:", error);

    res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
      return;
    }

    next();
  };
};