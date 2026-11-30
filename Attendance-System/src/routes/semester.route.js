import express from "express";
import controller from "../controllers/semester.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";

const router = express.Router();
const manager = requireRole("manager");
router.use(authMiddleware);
router.post("/create", manager, controller.create);
router.get("/getallsemester", manager, controller.findAll);
router.patch("/update/:id", manager, controller.updateStatus);

export default router;
