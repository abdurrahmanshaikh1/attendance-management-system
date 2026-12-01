import {attendanceGuard} from "../middlewares/attendanceGuard.js";
import {verifyLocation,recordCheck} from "../services/smartAttendance.service.js";
import { dashboardAnalytics } from "../services/dashboardAnalytics.js";
import express from "express";
import attendance from "../controllers/attendance.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";
import { recordAccess, sessionAccess } from "../middlewares/attendanceAccess.js";

const router = express.Router();
const staff = requireRole("manager", "teacher");
const student = requireRole("student");

router.use(authMiddleware);
router.get("/dashboard", requireRole("manager", "teacher", "student"), async (req, res) => {
  res.json({ data: await dashboardAnalytics(req.role, req.userId) });
});
router.get("/session/:qrSessionId", staff, sessionAccess, attendance.getAttendanceBySession);
router.put("/override/:id", staff, recordAccess, attendance.overrideStatus);
router.put("/session/:qrSessionId/mark-all", staff, sessionAccess, attendance.markAllPresent);
router.post("/preflight",student,attendanceGuard,async(req,res)=>{const input={...req.body,studentId:req.userId};const data=await recordCheck(input,req.attendanceContext,()=>verifyLocation(input));res.json({data:{message:"QR verified successfully. You are inside the permitted classroom radius.",distance:Math.round(data.distance),radius:data.radius}});});
router.post("/markattendance", student, attendanceGuard, attendance.markAttendance);
router.post("/:sessionId/markmanual", staff, sessionAccess, attendance.manuallyMarkPresent);
router.get("/roster/:sessionId", staff, sessionAccess, attendance.getRoster);
router.get("/records/session/:sessionId", staff, sessionAccess, attendance.getRecordsBySession);
router.get("/records/attended/:sessionId", staff, sessionAccess, attendance.getAttendedStudentIds);
router.get("/records/:sessionId/:studentId", staff, sessionAccess, attendance.getRecord);
router.put("/records/:sessionId/:studentId", staff, sessionAccess, attendance.manuallyMarkPresent);
router.patch("/records/:recordId", staff, recordAccess, attendance.updateRecord);
router.get("/getmyattendance/:courseId", student, attendance.getMyAttendance);

export default router;
