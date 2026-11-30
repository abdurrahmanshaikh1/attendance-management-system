import { timetableModel } from "../../models/timeTable.model.js";
import ITimeTableRepository from "../contracts/ITimeTableRepository.js";
import { AppError } from "../../utils/errors.js";

class MongoTimeTableRepository extends ITimeTableRepository {
  create(data) {
    return timetableModel.create(data);
  }

  list(filter) {
    return timetableModel.find(filter)
      .populate("course", "name code")
      .populate("class", "name section")
      .populate("teacher", "firstName lastName")
      .sort({ dayOfWeek: 1, startTime: 1 });
  }

  getAll() {
    return this.list({});
  }

  findBySemester(semesterId) {
    return this.list({ semester: semesterId });
  }

  findBySemesterRaw(semesterId) {
    return timetableModel.find({ semester: semesterId }).lean();
  }

  async deleteById(id) {
    const slot = await timetableModel.findByIdAndDelete(id);
    if (!slot) throw new AppError("Timetable slot not found.", 404);
    return slot;
  }
}

export default MongoTimeTableRepository;
