import express from "express";
import controller from "../controllers/enrollment.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";
import { courseAccess } from "../middlewares/attendanceAccess.js";

const router = express.Router();
const manager = requireRole("manager");
const staff = requireRole("manager", "teacher");
const student = requireRole("student");
router.use(authMiddleware);
router.post("/", manager, controller.enrollStudent);
router.get("/course/:courseId/attendance", staff, courseAccess, controller.getStudentsWithAttendance);
router.get("/course/:courseId", staff, courseAccess, controller.getEnrolledStudents);
router.get("/student/my-enrollments", student, controller.getStudentEnrollments);
router.get("/class/:classId", manager, controller.getClassEnrollments);
router.get("/", manager, controller.getAllEnrollments);
router.put("/:id", manager, controller.updateEnrollmentStatus);
router.delete("/:id", manager, controller.deleteEnrollment);

export default router;
