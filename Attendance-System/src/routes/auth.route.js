import express from "express";
import auth from "../controllers/auth.controller.js";
import { authMiddleware } from "../middlewares/authMiddleware..js";
import { authRateLimit } from "../middlewares/authRateLimit.js";

const router = express.Router();
router.post("/register", authRateLimit("register", 20, 900), auth.register);
router.post("/login", authRateLimit("login", 100, 900), auth.login);
router.post("/verify", authRateLimit("verify", 60, 900), auth.verifyEmail);
router.post("/claim-authorized", authRateLimit("claim-authorized", 20, 900), auth.claimAuthorizedMembership);
router.post("/resend-verification", authRateLimit("resend", 10, 900), auth.resendVerification);
router.post("/forgot-password", authRateLimit("forgot-password", 10, 900), auth.requestPasswordReset);
router.post("/reset-password", authRateLimit("reset-password", 20, 900), auth.resetPassword);
router.post("/change-password", authMiddleware, authRateLimit("password", 10, 900, (req) => req.userId), auth.changePassword);
router.post("/refresh", auth.refresh);
router.get("/me", auth.me);
router.post("/logout", auth.logout);

export default router;
