import mongoLectureRepository from "../repositories/implementations/mongoLectureRepository.js";
import mongoTimeTableRepository from "../repositories/implementations/mongoTimeTableRepository.js";
import mongoSemesterRepository from "../repositories/implementations/mongoSemesterRepository.js";
import mongoHolidayRepository from "../repositories/implementations/mongoHolidayRepository.js";
import { AppError } from "../utils/errors.js";

class timeTableService{
    constructor(){
        this.timeTableRepository = new mongoTimeTableRepository()
        this.lectureRepo = new mongoLectureRepository()
        this.semesterRepo = new mongoSemesterRepository()
        this.holidayRepo = new mongoHolidayRepository()
    }

    async createSlot(data) {
        if(!data.semester || !data.course) {
            throw new AppError("Semester and course are required to create a timetable.", 400);
        }
        return await this.timeTableRepository.create(data);
    }

    async getAllSlots() {
        return await this.timeTableRepository.getAll();
    }

    async getSlotBySemester(semesterId) {
        return await this.timeTableRepository.findBySemester(semesterId);
    }


    // async findBySemesterRaw(semesterId) {
    //     return await this.timeTableRepository.findBySemesterRaw(semesterId);
    // }

    async deleteById(id) {
        return await this.timeTableRepository.deleteById(id);
    }

    async generateLectures(semesterId, managerId) {  
      console.log("semesterId---->",semesterId);
          
    const semester = await this.semesterRepo.findById(semesterId);
    if (!semester) throw new Error("Semester not found");

    

    if (semester.status === "completed") {
      throw new Error("Cannot generate for completed semester");
    }

    // Holidays fetch
    const holidayDates = await this.holidayRepo.getHolidayDateStrings(semesterId);

    // Timetable slots fetch (raw — no populate needed)
    const slots = await this.timeTableRepository.findBySemesterRaw(semesterId);

    if (slots.length === 0) {
      throw new Error("No timetable slots found. Add slots first.");
    }

    // Loop through every day of semester
    const lecturesToCreate = [];
    const current = new Date(semester.startDate);
    const end = new Date(semester.endDate);

    while (current <= end) {
      const dayOfWeek = current.getDay();
      const dateStr = current.toDateString();

      // Holiday skip
      if (!holidayDates.includes(dateStr)) {
        const todaySlots = slots.filter(s => s.dayOfWeek === dayOfWeek);

        for (const slot of todaySlots) {
          lecturesToCreate.push({
            course: slot.course,
            class: slot.class,
            teacher: slot.teacher,
            semester: semesterId,
            timetable: slot._id,
            date: new Date(current),
            startTime: slot.startTime,
            endTime: slot.endTime,
            room: slot.room,
            type: "regular",
            status: "scheduled",
            createdBy: managerId
          });
        }
      }

      current.setDate(current.getDate() + 1);
    }

    if (lecturesToCreate.length === 0) {
      throw new Error("No lectures to generate. Check timetable slots.");
    }

    await this.lectureRepo.bulkCreate(lecturesToCreate);

    return {
      count: lecturesToCreate.length,
      message: `${lecturesToCreate.length} lectures generated successfully`
    };
  }
}

export default timeTableService;