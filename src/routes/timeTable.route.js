import express from "express";
import timeTableController from "../controllers/timeTable.controller.js";
import { authMiddleware } from "../middlewares/authMiddleware..js";

const router = express.Router();

router.use(authMiddleware);

router.post("/create", timeTableController.create);
router.get("/", timeTableController.getAll);
router.post("/generatelectures", timeTableController.generateLectures);
router.get("/:semesterId", timeTableController.findBySemester);
router.delete("/:id", timeTableController.deleteById)

export default router;
