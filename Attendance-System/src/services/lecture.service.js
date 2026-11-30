import { semesterModel } from '../models/semester.model.js'
import mongoLectureRepository from '../repositories/implementations/mongoLectureRepository.js'
import MongoLectureRequestRepository from '../repositories/implementations/mongoLectureRequestRepository.js'
import { AppError } from '../utils/errors.js'
import { generateLecturesForSemester } from '../utils/lectureGenerator.js'
import { lectureModel } from '../models/lecture.model.js'
import { courseModel } from '../models/course.model.js'

class lectureService {
  constructor () {
    this.lectureRepository = new mongoLectureRepository()
    this.lectureRequestRepository = new MongoLectureRequestRepository()
  }

  async createLecture (semesterId, managerId) {
    const semester = await semesterModel.findById(semesterId)
    if (!semester) throw new AppError('Semester not found', 404)
    if (semester.status === 'completed') {
      throw new AppError('Cannot generate lectures for completed semester', 409)
    }

    const count = await generateLecturesForSemester(
      semesterId,
      semester.startDate,
      semester.endDate,
      managerId
    )

    return { count, message: `${count} lectures generated` }
  }

  async getTodayLecturesByTeacher (teacherId) {
    return await this.lectureRepository.findTodayByTeacher(teacherId)
  }

  async getWeekLecturesByTeacher (teacherId) {
    return await this.lectureRepository.findWeekByTeacher(teacherId)
  }

  // LectureRequest methods
  async createLectureRequest (teacherId, course, data) {
    const { type, reason, requestedDate, requestedStartTime, requestedEndTime, lectureToCancel } = data;
    if (!["extra", "cancel"].includes(type) || typeof reason !== "string" || !reason.trim()) {
      throw new AppError("Choose a request type and enter a reason.", 400);
    }
    const request = { teacher: teacherId, course: course._id, class: course.class, type, reason: reason.trim().slice(0, 500) };
    if (type === "cancel") {
      const lecture = await lectureModel.findOne({ _id: lectureToCancel, teacher: teacherId, course: course._id, status: "scheduled" });
      if (!lecture) throw new AppError("Choose one of your scheduled lectures.", 404);
      request.lectureToCancel = lecture._id;
    } else {
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      if (!course.semester || !requestedDate || !Number.isFinite(Date.parse(requestedDate)) ||
          !time.test(requestedStartTime) || !time.test(requestedEndTime) || requestedStartTime >= requestedEndTime) {
        throw new AppError("Choose a valid date and time for a course with a semester.", 400);
      }
      Object.assign(request, { requestedDate, requestedStartTime, requestedEndTime });
    }
    return this.lectureRequestRepository.create(request);
  }

  async getPendingLectureRequests () {
    return await this.lectureRequestRepository.findPending()
  }

  async getLectureRequestsByTeacher (teacherId) {
    return await this.lectureRequestRepository.findByTeacher(teacherId)
  }

  async getLectureRequestById (id) {
    return await this.lectureRequestRepository.findById(id)
  }

  async reviewRequest (requestId, status, managerId) {
    if (!["approved", "rejected"].includes(status)) throw new AppError("Choose approved or rejected.", 400);
    const request = await this.lectureRequestRepository.findById(requestId)
    if (!request) throw new Error('Request not found')
    if (request.status !== 'pending') throw new AppError('Request already reviewed.', 409)

    // Approved extra class → lecture create karo
    if (status === 'approved' && request.type === 'extra') {
      const course = await courseModel.findById(request.course);
      if (!course?.semester) throw new AppError("The request course needs an assigned semester.", 409);
      await lectureModel.updateOne({ scheduleKey: `request:${request._id}` }, { $setOnInsert: {
        course: request.course,
        class: request.class,
        teacher: request.teacher,
        semester: course.semester,
        date: request.requestedDate,
        startTime: request.requestedStartTime,
        endTime: request.requestedEndTime,
        type: 'extra',
        status: 'scheduled',
        approvedBy: managerId,
        createdBy: managerId
      } }, { upsert: true, runValidators: true });
    }

    // Approved cancel → lecture cancel karo
    if (status === 'approved' && request.type === 'cancel') {
      const result = await lectureModel.updateOne(
        { _id: request.lectureToCancel, status: { $in: ["scheduled", "cancelled"] } },
        { $set: { status: "cancelled", cancelledBy: managerId, cancelReason: request.reason } },
      );
      if (!result.matchedCount) throw new AppError("The lecture can no longer be cancelled.", 409);
    }

    await this.lectureRequestRepository.updateStatus(requestId, status, managerId);
    return { message: `Request ${status}` }
  }

  // Lecture Repository methods
  async bulkCreateLectures (lectures) {
    return await this.lectureRepository.bulkCreate(lectures)
  }

  async getLectureById (id) {
    return await this.lectureRepository.findById(id)
  }

  async getLectureByIdWithClass (id) {
    return await this.lectureRepository.findByIdWithClass(id)
  }

  async getLectureByTeacherAndId (teacherId, lectureId) {
    return await this.lectureRepository.findByTeacherAndId(teacherId, lectureId)
  }

  async getScheduledLectureByTeacherAndId (teacherId, lectureId) {
    return await this.lectureRepository.findScheduledByTeacherAndId(
      teacherId,
      lectureId
    )
  }

  async getCompletedLecturesByCourse (courseId) {
    return await this.lectureRepository.findCompletedByCourse(courseId)
  }

  async updateLectureTopic (id, topic) {
    return await this.lectureRepository.updateTopic(id, topic)
  }

  async updateLectureStatus (id, status) {
    return await this.lectureRepository.updateStatus(id, status)
  }

  async cancelLectureForTeacher (id, cancelledBy) {
    const lecture = await lectureModel.findOneAndUpdate(
      { _id: id, status: "scheduled" }, { $set: { status: "cancelled", cancelledBy } },
      { returnDocument: "after" },
    );
    if (!lecture) throw new AppError("Only scheduled lectures can be cancelled.", 409);
    return lecture;
  }

  async createLectureEntry (data) {
    return await this.lectureRepository.create(data)
  }
}

export default lectureService
