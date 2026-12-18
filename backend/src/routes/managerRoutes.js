import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { getManagerDashboard } from "../controllers/dashboardController.js";
import { getManagerMealHistory, getManagerTodayMeal } from "../controllers/mealController.js";

const router = express.Router();

// Protected manager dashboard and meal views for the manager's own linked
// member profile. Every endpoint re-checks the role on the backend.
router.get("/dashboard", authMiddleware, getManagerDashboard);
router.get("/meals/today", authMiddleware, getManagerTodayMeal);
router.get("/meals/history", authMiddleware, getManagerMealHistory);

export default router;
