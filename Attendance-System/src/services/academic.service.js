import { academicCourseModel } from "../models/academicCourse.model.js";
import { semesterModel } from "../models/semester.model.js";
import { classModel } from "../models/class.model.js";
import { courseModel } from "../models/course.model.js";
import { lectureModel } from "../models/lecture.model.js";
import { timetableModel } from "../models/timeTable.model.js";
import { AppError } from "../utils/errors.js";
import { findAccount } from "./sessionAuth.service.js";

export async function semesterFields(data) {
  if (!data.course || !await academicCourseModel.exists({ _id: data.course })) throw new AppError("Select an existing academic course.", 400);
  const start = new Date(data.startDate), end = new Date(data.endDate);
  if (!data.name?.trim() || !Number.isFinite(+start) || !Number.isFinite(+end) || end <= start || end-start > 366*86400000) throw new AppError("Enter a semester name and a valid date range of up to one year.", 400);
  return {name:data.name.trim(),course:data.course,startDate:start,endDate:end};
}
export async function classFields(data, existing) {
  const merged = {...existing?.toObject(), ...data};
  const semester = merged.semester && await semesterModel.findById(merged.semester);
  if (!merged.course || !semester || String(semester.course)!==String(merged.course)) throw new AppError("Choose a course and one of its semesters.",400);
  if (existing && (String(existing.course)!==String(merged.course)||String(existing.semester)!==String(merged.semester)) && await courseModel.exists({class:existing._id})) throw new AppError("A class with subjects cannot be moved to another semester.",409);
  if (merged.teacher && (await findAccount(merged.teacher))?.roleId?.name!=="teacher") throw new AppError("Select a valid teacher.",400);
  return Object.fromEntries(["name","section","course","semester","teacher","latitude","longitude","radius"].filter(k=>merged[k]!==undefined).map(k=>[k,merged[k]]));
}
export async function protectSemesterChange(id) {
  if ((await Promise.all([classModel.exists({semester:id}),courseModel.exists({semester:id}),lectureModel.exists({semester:id}),timetableModel.exists({semester:id})])).some(Boolean)) throw new AppError("This semester has academic records and cannot be removed or reassigned.",409);
}
