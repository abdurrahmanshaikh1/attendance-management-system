import MongoAttendanceRecordRepository from '../repositories/implementations/mongoAttendanceRecordRepository.js';
import mongoCourseRepository from '../repositories/implementations/mongoCourseRepository.js'
import mongoEnrollRepository from '../repositories/implementations/mongoEnrollRepository.js';
import mongoLectureRepository from '../repositories/implementations/mongoLectureRepository.js';
import { AppError } from '../utils/errors.js'
import { findAccount } from './sessionAuth.service.js'
import { courseModel } from '../models/course.model.js';
import { classModel } from '../models/class.model.js'
import { semesterModel } from '../models/semester.model.js'
import { lectureModel } from '../models/lecture.model.js'
import { enrollmentModel } from '../models/enrollment.model.js'
import { timetableModel } from '../models/timeTable.model.js'

async function courseFields(data) {
  const fields = Object.fromEntries(Object.entries(data ?? {}).filter(([field]) =>
    ["name", "code", "type", "class", "teacher", "semester", "createdBy"].includes(field)));
  if (fields.semester === "") fields.semester = null;
  const [teacher, classroom, semester] = await Promise.all([
    fields.teacher ? findAccount(fields.teacher) : null,
    fields.class ? classModel.findById(fields.class) : null,
    fields.semester ? semesterModel.exists({ _id: fields.semester }) : null,
  ]);
  if ((fields.teacher && teacher?.roleId?.name !== "teacher") || (fields.class && !classroom) || (fields.semester && !semester)) {
    throw new AppError("Select a valid teacher, class and semester.", 400);
  }
  if(classroom?.semester && String(classroom.semester)!==String(fields.semester))throw new AppError("The subject semester must match its class.",400);
  return fields;
}

class courseService {
  constructor () {
    this.mongoCourseRepository = new mongoCourseRepository();
    this.lectureRepo = new mongoLectureRepository()
    this.enrollmentRepo = new mongoEnrollRepository()
    this.recordRepo = new MongoAttendanceRecordRepository()
  }
  async createCourse (data) {
    if (!data) {
      throw new AppError('Data not provided to make course', 404)
    }
    return await this.mongoCourseRepository.createCourse(await courseFields(data))
  }

  async getCoursesByClassId (classId) {
    if (!classId) {
      throw new AppError('ClassId not provided', 400)
    }
    return await this.mongoCourseRepository.getCoursesByClassId(classId)
  }

  async getCoursesByTeacherId (teacherId) {
    if (!teacherId) {
      throw new AppError('TeacherId not provided', 400)
    }
    return await this.mongoCourseRepository.getCoursesByTeacherId(teacherId)
  }

  async getAllCourses () {
    const courses = await this.mongoCourseRepository.getAllCourses()
    if (!courses) {
      throw new AppError('Error in fetching all courses', 404)
    }
    return courses
  }

  async updateCourse (courseid, data) {
    if (!courseid) {
      throw new AppError('Course id is required', 400)
    }
    const previous=await courseModel.findById(courseid);
    if(!previous)throw new AppError("Subject not found.",404);
    if((data.class&&String(data.class)!==String(previous.class)||data.semester&&String(data.semester)!==String(previous.semester)||data.teacher&&String(data.teacher)!==String(previous.teacher))&&(await lectureModel.exists({course:courseid})||await timetableModel.exists({course:courseid})))throw new AppError("This subject has scheduled lectures. Remove its timetable before reassigning it.",409);
    return await this.mongoCourseRepository.updateCourse(courseid, await courseFields({...previous.toObject(),...data}))
  }

  async deleteCourse (courseid) {
    if (!courseid) {
      throw new AppError('Course id is required', 400)
    }
    const dependsOnCourse = await Promise.all([
      lectureModel.exists({ course: courseid }),
      enrollmentModel.exists({ course: courseid }),
      timetableModel.exists({ course: courseid }),
    ]);
    if (dependsOnCourse.some(Boolean)) throw new AppError("This course has assignments or lecture history and cannot be deleted.", 409);
    return await this.mongoCourseRepository.deleteCourse(courseid)
  }

  async getCourseReport (courseId, teacherId) {
    const course = await this.mongoCourseRepository.findById(
      courseId,
      teacherId
    )
    if (!course) throw new Error('Course not found')

    const completedLectures = await this.lectureRepo.findCompletedByCourse(courseId)
    const lectureIds = completedLectures.map(l => l._id)
    const total = completedLectures.length

    const enrollments = await this.enrollmentRepo.getEnrollmentsByClass(course.class);

     const report = await Promise.all(
      enrollments.map(async ({ student }) => {
        const present = await this.recordRepo.countPresent(
          lectureIds,
          student._id
        );
        const percentage = this.calcAttendancePercent(present, total);
        return {
          student,
          present,
          total,
          percentage,
          isDefaulter: percentage < 75
        };
      })
    );

  }

  async getMyCourses(studentId){
    const enrollments = await this.enrollmentRepo.getEnrollmentsByStudent(studentId, true)
    const rows = await Promise.all(enrollments.map(async (enrollment) => {
      if (enrollment.course) return [{ _id: enrollment.course._id, course: enrollment.course }]
      if (!enrollment.class) return []
      const courses = await this.getCoursesByClassId(enrollment.class._id)
      return courses.filter((course) => course.type !== "elective").map((course) => ({ _id: course._id, course }))
    }))
    return [...new Map(rows.flat().map((row) => [String(row._id), row])).values()]
  }

  


}

export default courseService;
