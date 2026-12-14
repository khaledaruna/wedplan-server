
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { connectDB } from "./config/db.js";
import servicesRoutes from "./routes/servicesRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// 1. CORS must run before routes.
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// 2. Parse JSON request bodies.
app.use(express.json());

// 3. Register API routes.
app.use("/api/services", servicesRoutes);


// 4. Health check.
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "WedPlan API is running!",
  });
});

// 5. Start server after MongoDB connects.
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
