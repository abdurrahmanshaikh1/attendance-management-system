import express from "express";
import controller from "../controllers/timeTable.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
const manager = requireRole("manager");
router.use(authMiddleware);
router.post("/create", manager, controller.create);
router.get("/", manager, controller.getAll);
router.post("/generatelectures", manager, controller.generateLectures);
router.get("/:semesterId", manager, controller.findBySemester);
router.delete("/:id", manager, controller.deleteById);

export default router;
