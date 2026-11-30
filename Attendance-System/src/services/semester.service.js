import {semesterFields} from "./academic.service.js";
import mongoSemesterRepository from '../repositories/implementations/mongoSemesterRepository.js'

class semesterService {
  constructor () {
    this.mongoSemesterRepository = new mongoSemesterRepository()
  }

  async createSemester (data) {
    const {managerId}=data;
    const {name,startDate,endDate,course}=await semesterFields(data);
    return await this.mongoSemesterRepository.create({
      name, course,
      startDate,
      endDate,
      createdBy: managerId
    })
  }

  async create (data) {
    return await this.mongoSemesterRepository.create(data)
  }

  async findById (semesterId) {
    return await this.mongoSemesterRepository.findById(semesterId)
  }

  async findAll () {
    return await this.mongoSemesterRepository.findAll();
  }

  async updateStatus (semesterId, status) {
    return await this.mongoSemesterRepository.updateStatus(semesterId, status)
  }
}

export default semesterService
