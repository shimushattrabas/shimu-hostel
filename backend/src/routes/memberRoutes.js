import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { getMemberDashboard } from "../controllers/dashboardController.js";
import { getMemberMealHistory, getMemberTodayMeal } from "../controllers/mealController.js";

const router = express.Router();

// Protected member dashboard (real/demo isolated by account.isDemo)
router.get("/dashboard", authMiddleware, getMemberDashboard);
// Protected today's meal information for the authenticated member only.
router.get("/meals/today", authMiddleware, getMemberTodayMeal);
// Protected month-based meal history for the authenticated member only.
router.get("/meals/history", authMiddleware, getMemberMealHistory);

export default router;
