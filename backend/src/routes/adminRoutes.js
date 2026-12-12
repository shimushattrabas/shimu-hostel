import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

import {
  promoteMemberToAdmin,
  createNewMember,
  getMemberList,
  searchMembers
} from "../controllers/adminController.js";

const router = express.Router();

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
