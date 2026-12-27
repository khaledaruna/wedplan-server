import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import adminRoutes from "./routes/adminRoutes.js";
import servicesRoutes from "./routes/servicesRoutes.js";
import bookingsRoutes from "./routes/bookingsRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import subscriptionRoutes from "./routes/subscriptionRoutes.js";

import { connectDB } from "./config/db.js";
import { handleStripeWebhook } from "./controllers/subscriptionController.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const normalizeUrl = (url?: string): string =>
  (url || "").trim().replace(/\/$/, "");

// Keep CLIENT_URL strictly as the live site in .env and Render.
const liveClientUrl = normalizeUrl(process.env.CLIENT_URL);

// Optional comma-separated extra origins if needed later (e.g. preview deployments).
const extraOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => normalizeUrl(origin))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([liveClientUrl, "http://localhost:3000", ...extraOrigins].filter(Boolean))
);

export const getClientBaseUrl = (requestOrigin?: string): string => {
  const normalizedOrigin = normalizeUrl(requestOrigin);

  if (normalizedOrigin && allowedOrigins.includes(normalizedOrigin)) {
    return normalizedOrigin;
  }

  return liveClientUrl || "http://localhost:3000";
};

// 1. Configure CORS.
app.use(
  cors({
    origin: (origin, callback) => {
      const normalizedOrigin = normalizeUrl(origin);

      // Allow non-browser requests (webhooks, curl, health checks) and approved origins.
      if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked this origin: ${origin}`));
    },
    credentials: true,
  })
);

// 2. Stripe webhook must receive the original raw request body.
// Keep this route before express.json().
app.post(
  "/api/subscriptions/webhook",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

// 3. Parse JSON for all other API routes.
app.use(express.json());

// 4. Register API routes.
app.use("/api/services", servicesRoutes);
app.use("/api/bookings", bookingsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/subscriptions", subscriptionRoutes);

// 5. API health check.
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "WedPlan API is running!",
  });
});

// 6. Connect to MongoDB before starting Express.
const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`WedPlan server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start WedPlan server:", error);
    process.exit(1);
  }
};

startServer();
