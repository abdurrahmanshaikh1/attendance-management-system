import timeTableService from '../services/timeTable.service.js'

class timeTableController {
  constructor() {
    this.timeTableService = new timeTableService()
    this.generateLectures = this.generateLectures.bind(this);

  }

  create = async (req, res, next) => {
    try {
      const timeTableData = req.body
      const newTimeTable = await this.timeTableService.createSlot({
        ...timeTableData,
        createdBy: req.userId
      })
      res.status(201).json({
        success: true,
        data: newTimeTable,
        message: 'Timetable entry created successfully'
      })
    } catch (error) {
      next(error)
    }
  }

  getAll = async (req, res, next) => {
    try {
      const timetables = await this.timeTableService.getAllSlots()
      res.status(200).json({
        success: true,
        data: timetables,
        count: timetables.length,
        message: 'All timetables retrieved successfully'
      })
    } catch (error) {
      next(error)
    }
  }

  findBySemester = async (req, res, next) => {
    try {
      const { semesterId } = req.params
      const timetables = await this.timeTableService.getSlotBySemester(semesterId)
      res.status(200).json({
        success: true,
        data: timetables,
        count: timetables.length
      })
    } catch (error) {
      next(error)
    }
  }

  // findBySemesterRaw = async (req, res, next) => {
  //   try {
  //     const { semesterId } = req.params
  //     const timetables = await this.timeTableService.findBySemesterRaw(
  //       semesterId
  //     )
  //     res.status(200).json({
  //       success: true,
  //       data: timetables,
  //       count: timetables.length
  //     })
  //   } catch (error) {
  //     next(error)
  //   }
  // }

  deleteById = async (req, res, next) => {
    try {
      const { id } = req.params
      const timetable = await this.timeTableService.deleteById(id)
      res.status(200).json({
        success: true,
        data: timetable,
        message: 'Timetable entry deleted successfully'
      })
    } catch (error) {
      next(error)
    }
  }

  async generateLectures(req, res) {
    try {
      const semesterId = req.body.semesterId;

      const result = await this.timeTableService.generateLectures(
        semesterId,
        req.userId
      );
      res.status(201).json({ success: true, ...result });
    } catch (e) {
      res.status(400).json({ success: false, message: e.message });
    }
  }
}


export default new timeTableController()
