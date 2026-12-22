import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";

import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import memberRoutes from "./routes/memberRoutes.js";
import managerRoutes from "./routes/managerRoutes.js";
import devRoutes from "./routes/devRoutes.js";
import path from "path";
import fs from "fs";

const app = express();

// Security
app.use(helmet());

// Middleware
// CORS origins are explicit. Production requires CORS_ORIGIN; development keeps
// the existing local Vite origins without allowing arbitrary external origins.
const configuredOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const isProduction = process.env.NODE_ENV === "production";
const localDevelopmentOrigins = isProduction
  ? []
  : ["http://localhost:5173", "http://localhost:4173"];
const allowedOrigins = Array.from(new Set([...configuredOrigins, ...localDevelopmentOrigins]));

app.use(cors({
  origin(origin, callback) {
    // Requests without an Origin header (curl, server-to-server, health checks)
    // are not browser cross-site requests.
    if (!origin) return callback(null, true);
    return callback(null, allowedOrigins.includes(origin.replace(/\/+$/, "")));
  }
}));

// JSON body limit: allow small base64 image payloads (cropped images are capped server-side too).
app.use(express.json({ limit: "4mb" }));

// Health Check API
app.get("/api/health", (req, res) => {
  const isConnected = mongoose.connection.readyState === 1;

  res.status(isConnected ? 200 : 503).json({
    success: true,
    message: "Shimu Hostel Backend is running!",
    server: "Online",
    database: isConnected ? "Connected" : "Not Connected"
  });
});

// Authentication Routes
app.use("/api/auth", authRoutes);

// Admin Routes
app.use("/api/admin", adminRoutes);

// Member Routes
app.use("/api/member", memberRoutes);

// Manager Routes
app.use("/api/manager", managerRoutes);

// Serve locally uploaded profile images (fallback when GitHub image storage is not configured).
const uploadsDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });
app.use("/uploads", express.static(uploadsDir));

// Dev-only routes (demo preview). Disabled in production inside handlers too.
if (process.env.NODE_ENV !== "production") {
  app.use("/api/dev", devRoutes);
}

export default app;
