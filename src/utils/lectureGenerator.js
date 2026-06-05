import { lectureModel } from "../models/lecture.model.js";
import { holidayModel } from "../models/holiday.model.js";
import { timetableModel } from "../models/timetable.model.js";

export const generateLecturesForSemester = async (semesterId, startDate, endDate, managerId) => {
  // Saari holidays fetch karo
  const holidays = await holidayModel.find({ semester: semesterId });
  const holidayDates = holidays.map(h =>
    new Date(h.date).toDateString()
  );

  // Saara timetable fetch karo
  const timetables = await timetableModel.find({ semester: semesterId });

  const lecturesToCreate = [];
  const current = new Date(startDate);
  const end = new Date(endDate);

  while (current <= end) {
    const dayOfWeek = current.getDay();
    const dateStr = current.toDateString();

    if (!holidayDates.includes(dateStr)) {
      const slots = timetables.filter(t => t.dayOfWeek === dayOfWeek);

      for (const slot of slots) {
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

  if (lecturesToCreate.length > 0) {
    await lectureModel.insertMany(lecturesToCreate);
  }

  return lecturesToCreate.length;
};