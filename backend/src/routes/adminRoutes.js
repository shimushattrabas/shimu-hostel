import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import { getAdminMealInfo } from "../controllers/mealController.js";
import { getAdminDashboard } from "../controllers/dashboardController.js";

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
