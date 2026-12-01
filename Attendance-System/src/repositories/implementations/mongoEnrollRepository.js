import { courseModel } from '../../models/course.model.js'
import { enrollmentModel } from '../../models/enrollment.model.js'
import AuthorizedMember from '../../models/authorizedMember.model.js'
import { AppError } from '../../utils/errors.js'
import IEnrollRepository from '../contracts/IEnrollRepository.js'

class mongoEnrollRepository extends IEnrollRepository {
  async editableEnrollment(enrollmentId) {
    const enrollment = await enrollmentModel.findById(enrollmentId).select('student +membershipAuthorizationId');
    if (!enrollment) throw new AppError('Enrollment not found', 404);
    const authorizationId = enrollment.membershipAuthorizationId;
    if (authorizationId && !await AuthorizedMember.exists({
      _id: authorizationId, claimingUserId: enrollment.student, claimedUserId: enrollment.student,
    })) {
      throw new AppError('This enrollment is reserved by a membership claim. Retry after the claim finishes.', 409);
    }
    return { _id: enrollmentId, membershipAuthorizationId: authorizationId ?? null };
  }

  async enrollStudent(enrollmentData, reuseActive = false) {
    try {
      const identity = {
        student: enrollmentData.student,
        class: enrollmentData.class,
        course: enrollmentData.course || null
      };
      const existingEnrollment = await enrollmentModel.findOne(identity)

      if (existingEnrollment) {
        if (reuseActive && existingEnrollment.status === "active") return existingEnrollment;
        if (reuseActive) throw new AppError("The existing enrollment is inactive. Ask your manager to review it.", 409);
        throw new AppError('Student is already enrolled in this course/class', 400)
      }

      let enrollment;
      try {
        enrollment = await enrollmentModel.create(enrollmentData)
      } catch (error) {
        if (!reuseActive || error.code !== 11000) throw error;
        enrollment = await enrollmentModel.findOne({ ...identity, status: "active" });
        if (enrollment) return enrollment;
        throw new AppError("The existing enrollment is inactive. Ask your manager to review it.", 409);
      }
      
      if (!enrollment) {
        throw new AppError('Error in creating enrollment', 400)
      }

      // Populate references
      await enrollment.populate('student', 'firstName lastName email')
      await enrollment.populate('class', 'name')
      await enrollment.populate('course', 'name code')
      await enrollment.populate('enrolledBy', 'firstName lastName')

      return enrollment
    } catch (error) {
      throw error
    }
  }

  async getEnrolledStudents(courseId) {
    const course = await courseModel.findById(courseId);
    if (!course) throw new AppError("Course not found.", 404);
    const enrollments = await enrollmentModel.find({
      class: course.class,
      course: course.type === "elective" ? course._id : { $in: [null, course._id] },
      status: "active",
    }).populate("student", "firstName lastName email rollNo")
      .populate("class", "name section")
      .populate("course", "name code")
      .lean();
    return [...new Map(enrollments.filter(({ student }) => student)
      .map((entry) => [String(entry.student._id), entry])).values()];
  }

  async getEnrollmentsByStudent(studentId, includeHistory = false) {
    try {
      const enrollments = await enrollmentModel
        .find({ student: studentId, ...(includeHistory ? {} : { status: 'active' }) })
        .populate('student', 'firstName lastName email')
        .populate('class', 'name')
        .populate('course', 'name code')
        .populate('enrolledBy', 'firstName lastName')

      if (!enrollments) {
        throw new AppError('Error in fetching enrollments', 400)
      }

      return enrollments
    } catch (error) {
      throw error
    }
  }

  async updateEnrollmentStatus(enrollmentId, status) {
    try {
      const validStatuses = ['active', 'dropped', 'completed']
      if (!validStatuses.includes(status)) {
        throw new AppError('Invalid status value', 400)
      }

      const updatedEnrollment = await enrollmentModel.findOneAndUpdate(
        await this.editableEnrollment(enrollmentId),
        { status },
        { returnDocument: "after" }
      )

      if (!updatedEnrollment) {
        throw new AppError('The enrollment changed. Reload and retry.', 409)
      }

      await updatedEnrollment.populate('student', 'firstName lastName email')
      await updatedEnrollment.populate('class', 'name')
      await updatedEnrollment.populate('course', 'name code')

      return updatedEnrollment
    } catch (error) {
      throw error
    }
  }

  async deleteEnrollment(enrollmentId) {
    try {
      const deletedEnrollment = await enrollmentModel.findOneAndDelete(await this.editableEnrollment(enrollmentId))

      if (!deletedEnrollment) {
        throw new AppError('The enrollment changed. Reload and retry.', 409)
      }

      return deletedEnrollment
    } catch (error) {
      throw error
    }
  }

  async getEnrollmentsByClass(classId) {
    try {
      const enrollments = await enrollmentModel
        .find({ class: classId, status: 'active' })
        .populate('student', 'firstName lastName email')
        .populate('course', 'name code')

      if (!enrollments) {
        throw new AppError('Error in fetching enrollments', 400)
      }

      return enrollments
    } catch (error) {
      throw error
    }
  }

  async getAllEnrollments() {
    try {
      const enrollments = await enrollmentModel
        .find()
        .populate('student', 'firstName lastName email')
        .populate('class', 'name')
        .populate('course', 'name code')
        .populate('enrolledBy', 'firstName lastName')
        .sort({ createdAt: -1 })

      if (!enrollments) {
        throw new AppError('Error in fetching enrollments', 400)
      }

      return enrollments
    } catch (error) {
      throw error
    }
  }
}

export default mongoEnrollRepository
