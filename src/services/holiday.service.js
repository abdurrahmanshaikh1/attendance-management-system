import { semesterModel } from '../models/semester.model.js'
import mongoHolidayRepository from '../repositories/implementations/mongoHolidayRepository.js'
import { AppError } from '../utils/errors.js'

class holidayService {
  constructor () {
    this.holidayRepository = new mongoHolidayRepository()
  }

  async createHoliday ({ name, date, semester, type, managerId }) {
    console.log(semester, 'semesterId')
    const semesters = await semesterModel.findById(semester)
    if (!semesters) throw new Error('Semester not found')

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
