import {academicCourseModel} from "../models/academicCourse.model.js";
import express from "express";
import userController from "../controllers/user.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";
import { authRateLimit } from "../middlewares/authRateLimit.js";
import UserService from "../services/user.service.js";
import User from "../models/user.model.js";
import Role from "../models/role.model.js";
import { classModel } from "../models/class.model.js";
import { courseModel } from "../models/course.model.js";

const router = express.Router();
const users = new UserService();
const manager = requireRole("manager");
router.put("/:id/role", authMiddleware, requireRole("manager", "teacher"), userController.updateUserRole);
router.delete("/:id/role", authMiddleware, manager, userController.removeUserRole);
router.patch("/updateuser", authMiddleware, requireRole("manager", "teacher", "student"), userController.updateUser.bind(userController));
router.get("/allteachers", authMiddleware, manager, userController.getAllTeachers);
router.get("/allusers", authMiddleware, manager, userController.getAllUsers);
router.get("/allstudents", authMiddleware, manager, userController.getAllStudents);
router.get("/manager-summary", authMiddleware, manager, async (req, res) => {
  const roles = await Role.find({ name: { $in: ["teacher", "student"] } }).select("name").lean();
  const roleId = Object.fromEntries(roles.map(({ name, _id }) => [name, _id]));
  const [classes, courses, teachers, students] = await Promise.all([
    classModel.countDocuments(),
    academicCourseModel.countDocuments(),
    roleId.teacher ? User.countDocuments({ roleId: roleId.teacher }) : 0,
    roleId.student ? User.countDocuments({ roleId: roleId.student }) : 0,
  ]);
  res.json({ success: true, data: { classes, courses, teachers, students } });
});
router.post("/enroll-face", authMiddleware, requireRole("student"), authRateLimit("face-enrollment", 10, 900, (req) => req.userId), async (req, res) => {
  await users.enrollFace(req.userId, req.body?.password, req.body?.faceDescriptor);
  res.json({ success: true });
});
export default router;
