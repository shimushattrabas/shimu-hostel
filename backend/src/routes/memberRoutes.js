import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  getMemberDashboard,
  getMemberDirectory,
  getMemberDirectoryProfile,
} from "../controllers/dashboardController.js";
import { getMemberMealHistory, getMemberTodayMeal } from "../controllers/mealController.js";
import {
  getMyGuestMealRequests,
  getMyDailyMealRequest,
  getMyMealSettings,
  getMyUpcomingMealRequests,
  updateMyDailyMealRequest,
  updateMyMealSettings,
  getMyMealPause,
  updateMyMealPause,
} from "../controllers/memberMealRequestController.js";
import { getMemberMealMarketInformationController } from "../controllers/memberMealInformationController.js";
import { getPublishedMonthlyOverviewForMemberController } from "../controllers/monthlyBasicOverviewController.js";

const router = express.Router();

// Protected member dashboard (real/demo isolated by account.isDemo)
router.get("/dashboard", authMiddleware, getMemberDashboard);
router.get("/members", authMiddleware, getMemberDirectory);
router.get("/members/:memberId", authMiddleware, getMemberDirectoryProfile);
router.get("/meal-market-information", authMiddleware, getMemberMealMarketInformationController);
router.get("/monthly-basic-overview", authMiddleware, getPublishedMonthlyOverviewForMemberController);
// Protected today's meal information for the authenticated member only.
router.get("/meals/today", authMiddleware, getMemberTodayMeal);
// Protected month-based meal history for the authenticated member only.
router.get("/meals/history", authMiddleware, getMemberMealHistory);
router.route("/meal-settings")
  .get(authMiddleware, getMyMealSettings)
  .put(authMiddleware, updateMyMealSettings);
router.get("/meal-requests/upcoming", authMiddleware, getMyUpcomingMealRequests);
router.get("/meal-requests/guests", authMiddleware, getMyGuestMealRequests);
router.route("/meal-pause")
  .get(authMiddleware, getMyMealPause)
  .put(authMiddleware, updateMyMealPause);
router.route("/meal-requests")
  .get(authMiddleware, getMyDailyMealRequest)
  .put(authMiddleware, updateMyDailyMealRequest);

export default router;
