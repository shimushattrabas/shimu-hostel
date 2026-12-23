import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import { getAdminMealHistory, getAdminMealInfo } from "../controllers/mealController.js";
import { getAdminDashboard } from "../controllers/dashboardController.js";
import {
  getMyDailyMealRequest,
  getMyGuestMealRequests,
  getMyMealPause,
  getMyUpcomingMealRequests,
  updateMyDailyMealRequest,
  updateMyMealPause,
} from "../controllers/memberMealRequestController.js";

import {
  promoteMemberToAdmin,
  createNewMember,
  getMemberList,
  searchMembers,
  getMemberDirectoryController,
  getMemberDetails,
  updateMemberDetails,
  getManagerManagement,
  addManagerAssignment,
  replaceManagerAssignmentController,
} from "../controllers/adminController.js";

const router = express.Router();

router.get("/meals/today", authMiddleware, adminMiddleware, getAdminMealInfo);
router.get("/meals/history", authMiddleware, adminMiddleware, getAdminMealHistory);
router.get("/meal-requests/upcoming", authMiddleware, adminMiddleware, getMyUpcomingMealRequests);
router.get("/meal-requests/guests", authMiddleware, adminMiddleware, getMyGuestMealRequests);
router.route("/meal-requests")
  .get(authMiddleware, adminMiddleware, getMyDailyMealRequest)
  .put(authMiddleware, adminMiddleware, updateMyDailyMealRequest);
router.route("/meal-pause")
  .get(authMiddleware, adminMiddleware, getMyMealPause)
  .put(authMiddleware, adminMiddleware, updateMyMealPause);
router.get("/dashboard", authMiddleware, adminMiddleware, getAdminDashboard);

// Search Members
router.get(
  "/members/search",
  authMiddleware,
  adminMiddleware,
  searchMembers
);

// Get all real Members
router.get(
  "/members",
  authMiddleware,
  adminMiddleware,
  getMemberList
);

// Grouped member directory for Admin UI
router.get(
  "/members/directory",
  authMiddleware,
  adminMiddleware,
  getMemberDirectoryController
);

// Member details (admin-only)
router.get(
  "/members/:accountId",
  authMiddleware,
  adminMiddleware,
  getMemberDetails
);

// Update member profile (admin-only; cannot change memberId/loginId/password)
router.patch(
  "/members/:accountId",
  authMiddleware,
  adminMiddleware,
  updateMemberDetails
);

router.get(
  "/manager-assignments",
  authMiddleware,
  adminMiddleware,
  getManagerManagement
);

router.post(
  "/manager-assignments",
  authMiddleware,
  adminMiddleware,
  addManagerAssignment
);
router.put(
  "/manager-assignments/:assignmentId/replace",
  authMiddleware,
  adminMiddleware,
  replaceManagerAssignmentController
);

// Promote an existing Member to Admin
router.post(
  "/members/:accountId/promote",
  authMiddleware,
  adminMiddleware,
  promoteMemberToAdmin
);

// Create a new Member
router.post(
  "/members",
  authMiddleware,
  adminMiddleware,
  createNewMember
);

export default router;
