import MongoTimeTableRepository from "../repositories/implementations/mongoTimeTableRepository.js";
import { semesterModel } from "../models/semester.model.js";
import { courseModel } from "../models/course.model.js";
import { timetableModel } from "../models/timeTable.model.js";
import { AppError } from "../utils/errors.js";
import { generateLecturesForSemester } from "../utils/lectureGenerator.js";

const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

class TimeTableService {
  constructor() {
    this.repository = new MongoTimeTableRepository();
  }

  async createSlot({ course: courseId, semester: semesterId, dayOfWeek, startTime, endTime, room, createdBy }) {
    if (!courseId || !semesterId || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6 ||
        !time.test(startTime) || !time.test(endTime) || startTime >= endTime) {
      throw new AppError("Choose a course, semester, day and valid time range.", 400);
    }
    const [course, semester] = await Promise.all([courseModel.findById(courseId), semesterModel.findById(semesterId)]);
    if (!course?.teacher || !semester || semester.status === "completed" ||
        (course.semester && String(course.semester) !== String(semester._id))) {
      throw new AppError("Choose a course with a teacher assigned to this semester.", 400);
    }
    const overlappingSemesters=await semesterModel.distinct("_id",{startDate:{$lte:semester.endDate},endDate:{$gte:semester.startDate}});
    const conflict = await timetableModel.exists({
      semester: {$in:overlappingSemesters}, dayOfWeek, startTime: { $lt: endTime }, endTime: { $gt: startTime },
      $or: [{ teacher: course.teacher }, { class: course.class }, ...(room?.trim()?[{room:room.trim()}]:[])],
    });
    if (conflict) throw new AppError("The class or teacher already has a timetable slot during this time.", 409);
    return this.repository.create({
      course: course._id, class: course.class, teacher: course.teacher,
      semester: semester._id, dayOfWeek, startTime, endTime, room:room?.trim(), createdBy,
    });
  }

  getAllSlots() {
    return this.repository.getAll();
  }

  getSlotBySemester(semesterId) {
    return this.repository.findBySemester(semesterId);
  }

  deleteById(id) {
    return this.repository.deleteById(id);
  }

  async generateLectures(semesterId, managerId) {
    const semester = await semesterModel.findById(semesterId);
    if (!semester) throw new AppError("Semester not found.", 404);
    if (semester.status === "completed") throw new AppError("The semester is complete.", 409);
    const count = await generateLecturesForSemester(semesterId, semester.startDate, semester.endDate, managerId);
    return { count, message: `${count} new lectures generated.` };
  }
}

export default TimeTableService;
