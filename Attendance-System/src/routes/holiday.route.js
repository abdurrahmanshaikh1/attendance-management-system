import express from "express";
import controller from "../controllers/holiday.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
const manager = requireRole("manager");
router.use(authMiddleware);
router.post("/create", manager, controller.create);
router.get("/semester/:semesterId", manager, controller.findBySemester);
router.get("/semester/:semesterId/date-strings", manager, controller.getHolidayDateStrings);
router.delete("/delete/:id", manager, controller.deleteById);

export default router;
