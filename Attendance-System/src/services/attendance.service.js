import {withAttendanceLock} from "../utils/attendanceLock.js";
import {verifyLocation} from "./smartAttendance.service.js";
import { AppError } from "../utils/errors.js";
import MongoAttendanceRecordRepository from "../repositories/implementations/mongoAttendanceRecordRepository.js";
import MongoAttendanceSessionRepository from "../repositories/implementations/mongoAttendanceSessionRepository.js";
import MongoEnrollmentRepository from "../repositories/implementations/mongoEnrollRepository.js";
import { attendanceRecordModel } from "../models/attendance.model.js";
import { attendanceSessionModel } from "../models/session.model.js";
import { courseModel } from "../models/course.model.js";
import { lectureModel } from "../models/lecture.model.js";
import User from "../models/user.model.js";
import { enrollmentForCourse } from "../middlewares/attendanceAccess.js";
import { calculateDistance, calcAttendancePercent } from "../utils/attendanceHelper.js";
import { verifyFace } from "../utils/verifyFace.js";

function validateStatus(status) {
  if (!["present", "absent", "late"].includes(status)) throw new AppError("Invalid attendance status.", 400);
}

class AttendanceService {
  constructor() {
    this.records = new MongoAttendanceRecordRepository();
    this.sessions = new MongoAttendanceSessionRepository();
    this.enrollments = new MongoEnrollmentRepository();
  }

  getAttendanceBySession(sessionId) {
    return this.records.findBySession(sessionId);
  }

  async markAllPresent(session, userId) {
    const lecture = await lectureModel.findById(session.lecture);
    if (!lecture) throw new AppError("Lecture not found.", 404);

    const enrollments = await this.enrollments.getEnrolledStudents(lecture.course);
    const mark = { status: "present", markedBy: "manual", overriddenBy: userId };
    await attendanceRecordModel.bulkWrite([
      {
        updateMany: {
          filter: { session: session._id },
          update: { $set: mark },
        },
      },
      ...enrollments.map(({ student }) => ({
        updateOne: {
          filter: { session: session._id, student: student._id },
          update: { $set: mark, $setOnInsert: { lecture: lecture._id } },
          upsert: true,
        },
      })),
    ]);
    return this.getAttendanceBySession(session._id);
  }

  async markAttendance(data){
    const session=typeof data.qrToken==="string"?await attendanceSessionModel.findOne({qrToken:data.qrToken}).select("_id"):null;
    if(!session)return this.markAttendanceUnlocked(data);
    return withAttendanceLock(session._id,()=>this.markAttendanceUnlocked(data));
  }
  async markAttendanceUnlocked({ qrToken, latitude, longitude, accuracy, faceImage, studentId }) {
    const {session,distance}=await verifyLocation({qrToken,latitude,longitude,accuracy,studentId});
    const student = await User.findById(studentId).select("faceDescriptor");
    if (student?.faceDescriptor?.length !== 128) {
      throw new AppError("Set up face verification in your profile before scanning.", 422);
    }
    const match = await verifyFace(faceImage, student.faceDescriptor);
    if (!match.isMatched) throw new AppError("The photo did not match your registered face.", 422);
    if (!(await attendanceSessionModel.exists({ _id: session._id, status: "open", qrToken, qrExpiresAt: { $gt: new Date() } }))) {
      throw new AppError("The attendance session has ended.", 410);
    }

    return attendanceRecordModel.create({
      session: session._id, lecture: session.lecture._id, student: studentId,
      status: "present", markedBy: "face",
      location: { distance: Math.round(distance), isWithinRadius: true },
      faceMatch: { isMatched: true, confidence: match.confidence },
    });
  }

  getRecordsBySession(sessionId) {
    return this.records.findBySession(sessionId);
  }

  async getRoster(session) {
    const lecture = await lectureModel.findById(session.lecture);
    if (!lecture) throw new AppError("Lecture not found.", 404);
    const [enrollments, records] = await Promise.all([
      this.enrollments.getEnrolledStudents(lecture.course),
      this.records.findBySession(session._id),
    ]);
    const roster = new Map(enrollments.map(({ student }) => [
      String(student._id), { _id: student._id, student, status: "unmarked" },
    ]));
    for (const record of records) {
      if (record.student) roster.set(String(record.student._id), record);
    }
    return Array.from(roster.values(), ({ _id, student, status, markedBy }) => ({ _id, student, status, markedBy }));
  }

  getRecord(sessionId, studentId) {
    return this.records.findOne(sessionId, studentId);
  }

  getAttendedStudentIds(sessionId) {
    return this.records.getMarkedStudentIds(sessionId);
  }

  async manualMark(session, studentId, status, userId) {
    validateStatus(status);
    const lecture = await lectureModel.findById(session.lecture);
    const course = lecture && await courseModel.findById(lecture.course);
    if (!course || !(await enrollmentForCourse(course, studentId, false))) {
      throw new AppError("The student is not enrolled in this course.", 404);
    }
    return this.records.upsertRecord(session._id, studentId, {
      lecture: session.lecture, status, markedBy: "manual", overriddenBy: userId,
    });
  }

  async overrideRecord(recordId, userId, status, overrideReason) {
    validateStatus(status);
    return this.records.overrideRecord(recordId, {
      status, overriddenBy: userId,
      overrideReason: typeof overrideReason === "string" ? overrideReason.trim().slice(0, 500) : null,
    });
  }

  async getMyAttendanceReport(courseId, studentId) {
    const course = await courseModel.findById(courseId);
    if (!course || !(await enrollmentForCourse(course, studentId, false))) throw new AppError("Course not found.", 404);
    const lectures = await lectureModel.find({ course: courseId, status: "completed" }).select("date topic startTime").sort({ date: -1, startTime: -1 }).lean();
    const records = await attendanceRecordModel.find({ lecture: { $in: lectures.map(({ _id }) => _id) }, student: studentId })
      .select("lecture status").sort({ markedAt: 1 }).lean();
    const statuses = new Map(records.map(({ lecture, status }) => [String(lecture), status]));
    const history = lectures.map((lecture) => ({ ...lecture, status: statuses.get(String(lecture._id)) || "absent" }));
    const present = history.filter(({ status }) => status !== "absent").length;
    const total = history.length;
    const percentage = calcAttendancePercent(present, total);
    return { present, total, percentage, isDefaulter: total > 0 && percentage < 75, history };
  }
}

export default AttendanceService;
