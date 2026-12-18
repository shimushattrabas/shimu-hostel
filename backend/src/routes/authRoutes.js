import express from "express";
import { login, getCurrentSession } from "../controllers/authController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/login", login);
router.get("/me", authMiddleware, getCurrentSession);

export default router;
