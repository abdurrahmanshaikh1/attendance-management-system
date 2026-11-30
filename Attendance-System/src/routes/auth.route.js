import express from "express";
import auth from "../controllers/auth.controller.js";

const router = express.Router();
router.post("/register", auth.register);
router.post("/login", auth.login);
router.post("/verify", auth.verifyEmail);
router.post("/resend-verification", auth.resendVerification);
router.post("/refresh", auth.refresh);
router.get("/me", auth.me);
router.post("/logout", auth.logout);

export default router;
