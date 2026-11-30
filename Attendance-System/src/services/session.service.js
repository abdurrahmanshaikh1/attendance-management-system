import {withAttendanceLock} from "../utils/attendanceLock.js";
import {queueAttendanceEmails} from "./attendanceEmail.service.js";
import { randomBytes } from "node:crypto";
import MongoAttendanceSessionRepository from "../repositories/implementations/mongoAttendanceSessionRepository.js";
import { attendanceSessionModel } from "../models/session.model.js";
import { attendanceRecordModel } from "../models/attendance.model.js";
import { courseModel } from "../models/course.model.js";
import { enrollmentModel } from "../models/enrollment.model.js";
import { lectureModel } from "../models/lecture.model.js";
import { AppError } from "../utils/errors.js";

class SessionService {
  constructor() {
    this.sessions = new MongoAttendanceSessionRepository();
  }

  async startSession(data){return withAttendanceLock("lecture:"+data.lectureId,()=>this.startSessionUnlocked(data));}

  async startSessionUnlocked({ lectureId, teacherId, method, latitude, longitude, accuracy, radius=50, durationMinutes=15 }) {
    if (!["qr", "manual"].includes(method)) throw new AppError("Choose QR or manual attendance.", 400);
    const lecture = await lectureModel.findOne({ _id: lectureId, teacher: teacherId });
    if (!lecture || !["scheduled", "ongoing"].includes(lecture.status)) {
      throw new AppError("This lecture is unavailable for attendance.", 409);
    }
    const existing=await attendanceSessionModel.findOne({lecture:lectureId,status:"open"});
    if(existing)return existing;
    if(method==="qr"&&(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(radius)||radius<10||radius>500||!Number.isFinite(accuracy)||accuracy<=0||accuracy>Math.min(radius,100)||!Number.isInteger(durationMinutes)||durationMinutes<1||durationMinutes>120))throw new AppError("Capture an accurate teacher GPS location, a radius of 10-500 m, and a duration of 1-120 minutes.",400);
    const expiresAt=new Date(Date.now()+durationMinutes*60000);
    const session = await attendanceSessionModel.findOneAndUpdate(
      { lecture: lectureId, status: "open" },
      { $setOnInsert: {
        lecture: lectureId, class:lecture.class,
        ...(method==="qr"?{location:{latitude,longitude,accuracy},radius,expiresAt}:{}),
        teacher: teacherId,
        method,
        status: "open",
        qrToken: method === "qr" ? randomBytes(32).toString("hex") : null,
        qrExpiresAt: method === "qr" ? expiresAt : null,
      } },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
    await lectureModel.updateOne({ _id: lectureId, status: "scheduled" }, { $set: { status: "ongoing" } });
    if(method==="qr")await queueAttendanceEmails(session).catch(async()=>attendanceSessionModel.updateOne({_id:session._id},{$set:{emailError:"Email queue unavailable. Retry from the session panel."}}));
    return session;
  }

  getOpenSessionByLecture(lectureId) {
    return attendanceSessionModel.findOne({ lecture: lectureId, status: "open" });
  }

  getSessionByIdAndTeacher(sessionId, teacherId) {
    return attendanceSessionModel.findOne({ _id: sessionId, teacher: teacherId });
  }

  getSessionByQrToken(qrToken) {
    return this.sessions.findByQrToken(qrToken);
  }

  async closeSession(sessionId){return withAttendanceLock(sessionId,()=>this.closeSessionUnlocked(sessionId));}
  async closeSessionUnlocked(sessionId) {
    const session = await attendanceSessionModel.findById(sessionId);
    if (!session) throw new AppError("Session not found.", 404);
    const lecture = await lectureModel.findById(session.lecture);
    if (session.status === "closed" && lecture?.status === "completed") return session;
    const course = lecture && await courseModel.findById(lecture.course);
    if (!course) throw new AppError("The session course could not be found.", 409);
    await attendanceSessionModel.updateOne({ _id: sessionId, status: "open" }, {
      $set: { status: "closed", closedAt: new Date() },
    });
    const students = await enrollmentModel.distinct("student", {
      class: course.class,
      course: course.type === "elective" ? course._id : { $in: [null, course._id] },
      status: "active",
    });
    if (students.length) {
      await attendanceRecordModel.bulkWrite(students.map((student) => ({
        updateOne: {
          filter: { session: session._id, student },
          update: { $setOnInsert: { lecture: lecture._id, status: "absent", markedBy: "manual" } },
          upsert: true,
          timestamps: false,
        },
      })));
    }
    await lectureModel.updateOne({ _id: lecture._id }, { $set: { status: "completed" } });
    return attendanceSessionModel.findById(sessionId);
  }
}

export default SessionService;
