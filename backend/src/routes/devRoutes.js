import express from "express";
import {
  getDemoMemberDashboardPreview,
  getDemoMemberMealHistoryPreview,
  getDemoMemberTodayMealPreview,
} from "../controllers/devController.js";

const router = express.Router();

// Dev-only demo preview. No auth bypass to real data; returns demo data only.
router.get("/demo/member-dashboard", getDemoMemberDashboardPreview);
router.get("/demo/member-meals-today", getDemoMemberTodayMealPreview);
router.get("/demo/member-meals-history", getDemoMemberMealHistoryPreview);

export default router;
