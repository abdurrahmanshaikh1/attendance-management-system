import express from "express";
import controller from "../controllers/class.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
const manager = requireRole("manager");
const teacher = requireRole("teacher");
router.use(authMiddleware);
router.post("/create", manager, controller.createClass);
router.get("/getallclassofuser", teacher, controller.getAllClassOfUser);
router.get("/getclass/:classId", manager, controller.getClass);
router.get("/getallclass", manager, controller.getAllClass);
router.patch("/update/:id", manager, controller.updateClass);
router.delete("/delete/:id", manager, controller.deleteClass);

export default router;
