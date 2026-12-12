import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";

import authMiddleware from "./middleware/authMiddleware.js";

import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

const app = express();

// Security
app.use(helmet());

// Middleware
app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json());

// Health Check API
app.get("/api/health", (req, res) => {
  const isConnected = mongoose.connection.readyState === 1;

  res.status(200).json({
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

// Temporary Protected API Test
app.get("/api/protected-test", authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Protected API Access Granted!",
    account: {
      loginId: req.account.loginId,
      role: req.account.role
    }
  });
});

export default app;
