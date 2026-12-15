
import type { Request, Response, NextFunction } from "express";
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

    const issuer = process.env.AUTH_ISSUER;
    const audience = process.env.AUTH_AUDIENCE;

    if (!issuer || !audience) {
      throw new Error("JWT issuer or audience is not configured.");
    }

    const { payload } = await jwtVerify(token, getJWKS(), {
      issuer,
      audience,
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
