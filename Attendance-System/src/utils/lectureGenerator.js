import { lectureModel } from "../models/lecture.model.js";
import { holidayModel } from "../models/holiday.model.js";
import { timetableModel } from "../models/timeTable.model.js";
import { AppError } from "./errors.js";

export async function generateLecturesForSemester(semesterId, startDate, endDate, managerId) {
  const [holidays, slots] = await Promise.all([
    holidayModel.find({ semester: semesterId }).select("date").lean(),
    timetableModel.find({ semester: semesterId }).lean(),
  ]);
  if (!slots.length) throw new AppError("Add timetable slots before generating lectures.", 400);
  const dateKey = (date) => new Date(date).toISOString().slice(0, 10);
  const skipped = new Set(holidays.map(({ date }) => dateKey(date)));
  const start = new Date(dateKey(startDate));
  const end = new Date(dateKey(endDate));
  if (end < start || end - start > 366 * 86400000) throw new AppError("Choose a semester date range of up to one year.", 400);
  const operations = [];
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    if (skipped.has(dateKey(date))) continue;
    for (const slot of slots.filter(({ dayOfWeek }) => dayOfWeek === date.getUTCDay())) {
      operations.push({
        updateOne: {
          filter: { timetable: slot._id, date: new Date(date) },
          update: { $setOnInsert: {
            scheduleKey: `${slot._id}:${dateKey(date)}`,
            course: slot.course, class: slot.class, teacher: slot.teacher,
            semester: semesterId, startTime: slot.startTime, endTime: slot.endTime,
            room: slot.room, type: "regular", status: "scheduled", createdBy: managerId,
          } },
          upsert: true,
          timestamps: false,
        },
      });
    }
  }
  if (!operations.length) return 0;
  return (await lectureModel.bulkWrite(operations, { ordered: false })).upsertedCount;
}
