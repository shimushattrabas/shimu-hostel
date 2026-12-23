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
  addManagerMealExpense,
  addManagerMealMarket,
  editManagerMealExpense,
  editManagerMealMarket,
  getManagerMealCreditPayments,
  getManagerMealExpenses,
  addManagerMealCreditPayment,
  removeManagerMealMarket,
  removeManagerMealExpense,
} from "../controllers/managerMealExpenseController.js";
import {
  addManagerAssignmentAsManager,
  getManagerAssignmentOptionsController,
} from "../controllers/managerAssignmentController.js";
import {
  addManagerRiceContribution,
  addManagerRiceDistribution,
  getManagerMemberRice,
  getManagerRice,
  getManagerRiceDistributionHistory,
  editManagerRiceContribution,
} from "../controllers/managerRiceController.js";
import {
  getManagerMember,
  getManagerMemberUpcomingMealRequests,
  getManagerMembers,
  updateManagerMemberMealPause,
  updateManagerMemberMealRequest,
} from "../controllers/managerMemberMealController.js";
import {
  getNextMonthBillingController,
  saveNextMonthBillingController,
} from "../controllers/nextMonthBillingController.js";
import {
  getMonthlyBasicOverviewController,
  publishMonthlyBasicOverviewController,
} from "../controllers/monthlyBasicOverviewController.js";

const router = express.Router();

// Protected manager dashboard and meal views for the manager's own linked
// member profile. Every endpoint re-checks the role on the backend.
router.get("/dashboard", authMiddleware, getManagerDashboard);
router.get("/members", authMiddleware, getManagerMembers);
router.route("/next-month-billing")
  .get(authMiddleware, getNextMonthBillingController)
  .put(authMiddleware, saveNextMonthBillingController);
router.route("/monthly-basic-overview")
  .get(authMiddleware, getMonthlyBasicOverviewController)
  .post(authMiddleware, publishMonthlyBasicOverviewController);
router.get("/members/:memberId", authMiddleware, getManagerMember);
router.get("/members/:memberId/meal-requests/upcoming", authMiddleware, getManagerMemberUpcomingMealRequests);
router.put("/members/:memberId/meal-requests", authMiddleware, updateManagerMemberMealRequest);
router.put("/members/:memberId/meal-pause", authMiddleware, updateManagerMemberMealPause);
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
router.get("/rice-management", authMiddleware, getManagerRice);
router.get("/rice-management/members/:memberId", authMiddleware, getManagerMemberRice);
router.post("/rice-management/members/:memberId/contributions", authMiddleware, addManagerRiceContribution);
router.put(
  "/rice-management/members/:memberId/contributions/:contributionId",
  authMiddleware,
  editManagerRiceContribution
);
router.route("/rice-management/distributions")
  .get(authMiddleware, getManagerRiceDistributionHistory)
  .post(authMiddleware, addManagerRiceDistribution);
router.route("/meal-expenses")
  .get(authMiddleware, getManagerMealExpenses)
  .post(authMiddleware, addManagerMealExpense);
router.route("/meal-expenses/:expenseId")
  .put(authMiddleware, editManagerMealExpense)
  .delete(authMiddleware, removeManagerMealExpense);
router.post("/meal-markets", authMiddleware, addManagerMealMarket);
router.route("/meal-markets/:marketId")
  .put(authMiddleware, editManagerMealMarket)
  .delete(authMiddleware, removeManagerMealMarket);
router.route("/credit-payments")
  .get(authMiddleware, getManagerMealCreditPayments)
  .post(authMiddleware, addManagerMealCreditPayment);
router.get("/manager-assignments", authMiddleware, getManagerAssignmentOptionsController);
router.post("/manager-assignments", authMiddleware, addManagerAssignmentAsManager);

export default router;
