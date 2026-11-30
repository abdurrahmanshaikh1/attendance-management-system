import mongoose from "mongoose";
import { courseModel } from "../models/course.model.js";
import { lectureModel } from "../models/lecture.model.js";
import { attendanceSessionModel } from "../models/session.model.js";
import { attendanceRecordModel } from "../models/attendance.model.js";
import { enrollmentModel } from "../models/enrollment.model.js";
import { AppError } from "../utils/errors.js";

export function scopedResource(Model, identify, owner = "teacher") {
  return async (req, res, next) => {
    const id = identify(req);
    if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid resource ID.", 400);
    const filter = { _id: id };
    if (req.role === "teacher") filter[owner] = req.userId;
    const resource = await Model.findOne(filter);
    if (!resource) throw new AppError("Resource not found.", 404);
    req.attendanceResource = resource;
    next();
  };
}

export const courseAccess = scopedResource(courseModel, (req) => req.params.courseId || req.body?.course);
export const lectureAccess = scopedResource(lectureModel, (req) => req.params.lectureId || req.params.id || req.body?.lectureId);
export const sessionAccess = scopedResource(attendanceSessionModel, (req) => req.params.sessionId || req.params.qrSessionId);

export async function recordAccess(req, res, next) {
  const id = req.params.recordId || req.params.id;
  if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid attendance record ID.", 400);
  const record = await attendanceRecordModel.findById(id).select("session");
  const scope = req.role === "teacher" ? { teacher: req.userId } : {};
  if (!record || !(await attendanceSessionModel.exists({ _id: record.session, ...scope }))) {
    throw new AppError("Attendance record not found.", 404);
  }
  next();
}

export async function enrollmentForCourse(course, studentId, activeOnly = true) {
  const status = activeOnly ? "active" : { $in: ["active", "completed", "dropped"] };
  return enrollmentModel.exists({
    student: studentId,
    class: course.class,
    course: course.type === "elective" ? course._id : { $in: [null, course._id] },
    status,
  });
}
