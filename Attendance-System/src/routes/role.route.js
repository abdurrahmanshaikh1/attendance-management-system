import express from "express";
import Role from "../models/role.model.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
router.get("/", authMiddleware, requireRole("manager"), async (req, res) => {
  const data = await Role.find({ name: { $in: ["manager", "teacher", "student"] } }).sort("name").lean();
  res.json({ success: true, data });
});
export default router;
