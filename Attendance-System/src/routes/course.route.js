import express from "express";
import controller from "../controllers/course.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
const manager = requireRole("manager");
const teacher = requireRole("teacher");
const student = requireRole("student");
router.use(authMiddleware);
router.post("/create", manager, controller.create);
router.get("/allcourses/:classId", manager, controller.fetchCoursesByClassId);
router.get("/teacher", teacher, controller.fetchCoursesByTeacherId);
router.get("/allcourses", manager, controller.getAllCourses);
router.patch("/update/:id", manager, controller.updateCourse);
router.delete("/delete/:id", manager, controller.deleteCourse);
router.get("/mycourses", student, controller.getMyCourses);

export default router;
