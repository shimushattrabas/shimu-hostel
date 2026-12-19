import express from "express";
import { login, getCurrentSession } from "../controllers/authController.js";
import { getMyProfile, changeMyPassword, changeMyLoginId, uploadMyProfileImage } from "../controllers/profileController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/login", login);
router.get("/me", authMiddleware, getCurrentSession);
router.get("/profile", authMiddleware, getMyProfile);
router.post("/change-password", authMiddleware, changeMyPassword);
router.post("/change-login-id", authMiddleware, changeMyLoginId);
router.post("/profile-image", authMiddleware, uploadMyProfileImage);

export default router;
