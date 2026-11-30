import express from "express";
import controller from "../controllers/lecture.controller.js";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";
import { courseAccess, lectureAccess } from "../middlewares/attendanceAccess.js";
import { lectureModel } from "../models/lecture.model.js";
import { attendanceSessionModel } from "../models/session.model.js";

const router = express.Router();
const manager = requireRole("manager");
const staff = requireRole("manager", "teacher");
const teacher = requireRole("teacher");
router.use(authMiddleware);
router.post("/bulk", manager, controller.bulkCreateLectures);
router.post("/create", manager, controller.create);
router.get("/:id/with-class", staff, lectureAccess, controller.getLectureWithClass);
router.get("/teacher/:teacherId/:lectureId", staff, lectureAccess, controller.getLectureByTeacherAndId);
router.get("/teacher/:teacherId/:lectureId/scheduled", staff, lectureAccess, controller.getScheduledLecture);
router.get("/course/:courseId/completed", staff, courseAccess, controller.getCompletedLectures);
router.patch("/:id/status", manager, controller.updateStatus);
router.patch("/:id/cancel", manager, controller.cancelLecture);
router.get("/teacher/today", teacher, controller.getTodayLectures);
router.get("/teacher/week", teacher, controller.getWeekLectures);
router.get("/semester/:semesterId", manager, async (req, res) => {
  const lectures = await lectureModel.find({ semester: req.params.semesterId })
    .select("date startTime endTime status topic course class teacher")
    .populate("course", "name code").populate("class", "name section")
    .populate("teacher", "firstName lastName").sort({ date: 1, startTime: 1 }).lean();
  const sessions = await attendanceSessionModel.find({ lecture: { $in: lectures.map(({ _id }) => _id) } })
    .select("lecture").sort({ startedAt: 1 }).lean();
  const sessionIds = new Map(sessions.map(({ _id, lecture }) => [String(lecture), _id]));
  const data = lectures.map((lecture) => ({ ...lecture, attendanceSessionId: sessionIds.get(String(lecture._id)) }));
  res.json({ success: true, data });
});
router.patch("/:id/topic", teacher, lectureAccess, controller.updateTopic);
router.get("/:id", staff, lectureAccess, controller.getLectureById);
router.post("/request", teacher, courseAccess, controller.createLectureRequest);
router.get("/requests/pending", manager, controller.getPendingLectureRequests);
router.get("/requests/teacher", teacher, controller.getLectureRequestsByTeacher);
router.get("/requests/:id", manager, controller.getLectureRequestById);
router.patch("/requests/:id", manager, controller.reviewRequest);

export default router;
