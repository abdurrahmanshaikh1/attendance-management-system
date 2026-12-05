import express from "express";
import Role from "../models/role.model.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
router.get("/", authMiddleware, requireRole("manager", "teacher"), async (req, res) => {
  const names = req.role === "manager" ? ["manager", "teacher", "student"] : ["student"];
  const data = await Role.find({ name: { $in: names } }).sort("name").lean();
  res.json({ success: true, data });
});
export default router;
