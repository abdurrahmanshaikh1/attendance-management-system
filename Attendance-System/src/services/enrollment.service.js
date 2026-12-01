import mongoEnrollRepository from '../repositories/implementations/mongoEnrollRepository.js'
import mongoLectureRepository from '../repositories/implementations/mongoLectureRepository.js'
import MongoAttendanceRecordRepository from '../repositories/implementations/mongoAttendanceRecordRepository.js'
import { AppError } from '../utils/errors.js'
import { classModel } from '../models/class.model.js'
import { courseModel } from '../models/course.model.js'
import { findAccount } from './sessionAuth.service.js'
import User from '../models/user.model.js'
import { enrollmentModel } from '../models/enrollment.model.js'

class enrollmentService {
  constructor() {
    this.mongoEnrollRepository = new mongoEnrollRepository()
    this.lectureRepo = new mongoLectureRepository()
    this.recordRepo = new MongoAttendanceRecordRepository()
  }

  async enrollStudent(enrollmentData, membershipAuthorizationId) {
    try {
      // Validate required fields
      if (!enrollmentData.student) {
        throw new AppError('Student ID is required', 400)
      }

      if (!enrollmentData.class) {
        throw new AppError('Class ID is required', 400)
      }

      const [student, classroom, course, pendingClaim] = await Promise.all([
        findAccount(enrollmentData.student),
        classModel.exists({ _id: enrollmentData.class }),
        enrollmentData.course ? courseModel.findById(enrollmentData.course) : null,
        membershipAuthorizationId && User.exists({
          _id: enrollmentData.student, isVerified: true, isSample: { $ne: true },
          "membershipClaim.authorizationId": membershipAuthorizationId, "membershipClaim.startedAt": { $ne: null },
          "membershipClaim.appliedAt": null,
        }),
      ]);
      if (membershipAuthorizationId && !pendingClaim) throw new AppError("The membership claim changed. Retry the verification link.", 409);
      if ((!pendingClaim && student?.roleId?.name !== "student") || !classroom ||
          (enrollmentData.course && String(course?.class) !== String(classroom._id))) {
        throw new AppError("Choose a student and a course that belongs to the selected class.", 400);
      }
      const enrollment = await this.mongoEnrollRepository.enrollStudent(enrollmentData, Boolean(membershipAuthorizationId))

      return enrollment
    } catch (error) {
      throw error
    }
  }

  async prepareMembershipEnrollment(data, authorizationId) {
    const enrollment = await this.enrollStudent(data, authorizationId);
    const reserved = await enrollmentModel.updateOne({
      _id: enrollment._id, student: data.student, class: data.class, course: null, status: "active",
      membershipAuthorizationId: { $in: [null, authorizationId] },
    }, { $set: { membershipAuthorizationId: authorizationId } });
    if (!reserved.matchedCount) throw new AppError("The active class enrollment changed. Retry the membership claim.", 409);
  }

  async getEnrolledStudents(courseId) {
    try {
      if (!courseId) {
        throw new AppError('Course ID is required', 400)
      }

      const enrollments = await this.mongoEnrollRepository.getEnrolledStudents(courseId)

      return enrollments
    } catch (error) {
      throw error
    }
  }

  async getEnrollmentsByStudent(studentId) {
    try {
      if (!studentId) {
        throw new AppError('Student ID is required', 400)
      }

      const enrollments = await this.mongoEnrollRepository.getEnrollmentsByStudent(studentId)

      return enrollments
    } catch (error) {
      throw error
    }
  }

  async updateEnrollmentStatus(enrollmentId, status) {
    try {
      if (!enrollmentId) {
        throw new AppError('Enrollment ID is required', 400)
      }

      if (!status) {
        throw new AppError('Status is required', 400)
      }

      const updatedEnrollment = await this.mongoEnrollRepository.updateEnrollmentStatus(
        enrollmentId,
        status
      )

      return updatedEnrollment
    } catch (error) {
      throw error
    }
  }

  async deleteEnrollment(enrollmentId) {
    try {
      if (!enrollmentId) {
        throw new AppError('Enrollment ID is required', 400)
      }

      await this.mongoEnrollRepository.deleteEnrollment(enrollmentId)

      return { message: 'Enrollment deleted successfully' }
    } catch (error) {
      throw error
    }
  }

  async getEnrollmentsByClass(classId) {
    try {
      if (!classId) {
        throw new AppError('Class ID is required', 400)
      }

      const enrollments = await this.mongoEnrollRepository.getEnrollmentsByClass(classId)

      return enrollments
    } catch (error) {
      throw error
    }
  }

  /**
   * Get all students enrolled in a course with their overall attendance %
   * for that course (based on completed lectures).
   */
  async getStudentsWithAttendance(courseId) {
    try {
      if (!courseId) throw new AppError('Course ID is required', 400)

      // 1. Get all active enrollments for this course
      const enrollments = await this.mongoEnrollRepository.getEnrolledStudents(courseId)

      // 2. Get all completed lectures for this course
      const completedLectures = await this.lectureRepo.findCompletedByCourse(courseId)
      const lectureIds = completedLectures.map(l => l._id)
      const totalLectures = completedLectures.length

      // 3. For each student, compute attendance %
      const students = await Promise.all(
        enrollments.map(async (enrollment) => {
          const studentId = enrollment.student?._id
          const present = studentId
            ? await this.recordRepo.countPresent(lectureIds, studentId)
            : 0
          const percentage = totalLectures > 0
            ? Math.round((present / totalLectures) * 100)
            : null
          return {
            enrollmentId: enrollment._id,
            student: enrollment.student,
            class: enrollment.class,
            status: enrollment.status,
            present,
            totalLectures,
            attendancePercentage: percentage,
            isDefaulter: percentage !== null && percentage < 75,
          }
        })
      )

      return students
    } catch (error) {
      throw error
    }
  }

  async getAllEnrollments() {
    try {
      const enrollments = await this.mongoEnrollRepository.getAllEnrollments()

      return enrollments
    } catch (error) {
      throw error
    }
  }
}

export default enrollmentService
