import { semesterModel } from '../models/semester.model.js'
import mongoHolidayRepository from '../repositories/implementations/mongoHolidayRepository.js'
import { AppError } from '../utils/errors.js'

class holidayService {
  constructor () {
    this.holidayRepository = new mongoHolidayRepository()
  }

  async createHoliday ({ name, date, semester, type, managerId }) {

    const semesters = await semesterModel.findById(semester)
    if (!semesters) throw new AppError("Semester not found",404);
    if(!Number.isFinite(+new Date(date))||!name?.trim())throw new AppError("Enter a valid holiday name and date.",400);
    const existing=await this.holidayRepository.findBySemester(semester);
    if(existing.some(h=>new Date(h.date).toISOString().slice(0,10)===new Date(date).toISOString().slice(0,10)))throw new AppError("A holiday already exists on this date.",409);

    return await this.holidayRepository.create({
      name,
      date,
      type,
      semester: semesters._id,
      createdBy: managerId
    })
  }

  async findBySemester (semesterId) {
    return await this.holidayRepository.findBySemester(semesterId)
  }

  async getHolidayDateStrings (semesterId) {
    return await this.holidayRepository.getHolidayDateStrings(semesterId)
  }

  async deleteById (id) {
    return await this.holidayRepository.deleteById(id)
  }
}

export default holidayService
