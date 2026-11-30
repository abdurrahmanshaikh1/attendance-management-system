import express from "express";
import controller from "../controllers/session.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";
import { lectureAccess, sessionAccess } from "../middlewares/attendanceAccess.js";

const router = express.Router();
const teacher = requireRole("teacher");
const staff = requireRole("manager", "teacher");
const manager = requireRole("manager");
router.use(authMiddleware);
router.post("/start", teacher, lectureAccess, controller.createAttendanceSession);
router.get("/attendance/lecture/:lectureId", staff, lectureAccess, controller.getOpenSessionByLecture);
router.get("/:sessionId", staff, sessionAccess, controller.getSessionByTeacher);
router.get("/attendance/qr/:qrToken", manager, controller.getSessionByQrToken);
router.post("/:sessionId/close", staff, sessionAccess, controller.closeSession);

export default router;
