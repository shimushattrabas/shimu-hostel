import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { getManagerDashboard } from "../controllers/dashboardController.js";
import {
  getManagerMealHistory,
  getManagerMealRecords,
  getManagerDailyMealRecords,
  getManagerTodayMeal,
  saveManagerDailyMealRecord,
} from "../controllers/mealController.js";
import {
  confirmManagerMealCheckIn,
  getManagerMealCheckIn,
  getManagerMealCheckIns,
  updateManagerMealCheckIn,
} from "../controllers/mealCheckInController.js";
import {
  addManagerMemberDeposit,
  editManagerMemberDeposit,
  getManagerMealBalance,
  getManagerMemberMealBalanceDetail,
  removeManagerMemberDeposit,
} from "../controllers/managerMealBalanceController.js";
import {
  addManagerAssignmentAsManager,
  getManagerAssignmentOptionsController,
} from "../controllers/managerAssignmentController.js";

const router = express.Router();

// Protected manager dashboard and meal views for the manager's own linked
// member profile. Every endpoint re-checks the role on the backend.
router.get("/dashboard", authMiddleware, getManagerDashboard);
router.get("/meals/today", authMiddleware, getManagerTodayMeal);
router.get("/meals/history", authMiddleware, getManagerMealHistory);
router.get("/meals/records", authMiddleware, getManagerMealRecords);
router.route("/meals/daily")
  .get(authMiddleware, getManagerDailyMealRecords)
  .put(authMiddleware, saveManagerDailyMealRecord);
router.get("/check-ins", authMiddleware, getManagerMealCheckIns);
router.route("/check-ins/:id")
  .get(authMiddleware, getManagerMealCheckIn)
  .put(authMiddleware, updateManagerMealCheckIn);
router.post("/check-ins/:id/confirm", authMiddleware, confirmManagerMealCheckIn);
router.get("/meal-balance", authMiddleware, getManagerMealBalance);
router.get("/meal-balance/:memberId", authMiddleware, getManagerMemberMealBalanceDetail);
router.post("/meal-balance/:memberId/deposits", authMiddleware, addManagerMemberDeposit);
router.put("/meal-balance/:memberId/deposits/:depositId", authMiddleware, editManagerMemberDeposit);
router.delete("/meal-balance/:memberId/deposits/:depositId", authMiddleware, removeManagerMemberDeposit);
router.get("/manager-assignments", authMiddleware, getManagerAssignmentOptionsController);
router.post("/manager-assignments", authMiddleware, addManagerAssignmentAsManager);

export default router;
