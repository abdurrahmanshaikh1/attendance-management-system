import mongoose from "mongoose";
import { attendanceRecordModel } from "../models/attendance.model.js";
import { semesterModel } from "../models/semester.model.js";
import { classModel } from "../models/class.model.js";
import { courseModel } from "../models/course.model.js";
import { enrollmentModel } from "../models/enrollment.model.js";

import { academicCourseModel } from "../models/academicCourse.model.js";
import User from "../models/user.model.js";
import Role from "../models/role.model.js";

const groupCounts = key => ({
  $group: {
    _id: key,
    present: { $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] } },
    late: { $sum: { $cond: [{ $eq: ["$status", "late"] }, 1, 0] } },
    absent: { $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] } },
  },
});

export async function dashboardAnalytics(role, userId) {
  const id = new mongoose.Types.ObjectId(userId);
  const pipeline = [];
  if (role === "student") pipeline.push({ $match: { student: id } });
  pipeline.push(
    { $lookup: { from: "lectures", localField: "lecture", foreignField: "_id", as: "lesson" } },
    { $unwind: "$lesson" },
    { $match: { "lesson.status": "completed" } },
    { $lookup: { from: courseModel.collection.name, localField: "lesson.course", foreignField: "_id", as: "subject" } },
    { $unwind: "$subject" },
  );
  if (role === "teacher") pipeline.push({ $match: { "subject.teacher": id, "lesson.teacher": id } });
  pipeline.push(
    { $sort: { markedAt: 1, _id: 1 } },
    { $group: { _id: { lecture: "$lecture", student: "$student" }, row: { $last: "$$ROOT" } } },
    { $replaceWith: "$row" },
    { $facet: {
      totals: [groupCounts(null)],
      programs: [
        { $lookup: { from: classModel.collection.name, localField: "lesson.class", foreignField: "_id", as: "campusClass" } },
        { $lookup: { from: academicCourseModel.collection.name, localField: "campusClass.course", foreignField: "_id", as: "program" } },
        { $unwind: "$program" }, groupCounts({id:"$program._id", name:"$program.name"}), { $sort: {"_id.name":1} },
      ],
      daily: [groupCounts({ $dateToString: { format: "%Y-%m-%d", date: "$lesson.date" } }), { $sort: { _id: -1 } }, { $limit: 31 }],
      monthly: [groupCounts({ $dateToString: { format: "%Y-%m", date: "$lesson.date" } }), { $sort: { _id: -1 } }, { $limit: 12 }],
      subjects: [groupCounts({ id: "$subject._id", name: "$subject.name" }), { $sort: { "_id.name": 1 } }],
      recent: [{ $sort: { markedAt: -1 } }, { $limit: 6 }, { $project: { _id: 0, name: "$subject.name", status: 1, markedAt: 1 } }],
    } },
  );
  const [stats] = await attendanceRecordModel.aggregate(pipeline);
  if (role === "manager") {
    const roles = await Role.find({name:{$in:["teacher","student"]}}).select("name").lean();
    stats.newPeople = await User.find({roleId:{$in:roles.map(role=>role._id)}})
      .select("firstName lastName roleId createdAt").populate("roleId","name").sort({createdAt:-1}).limit(5).lean();
    stats.activeSemesters = await semesterModel.countDocuments({ status: "active" });
    stats.newClasses = await classModel.find().select("name createdAt").sort({ createdAt: -1 }).limit(5).lean();
  }
  if (role === "teacher") {
    const subjects = await courseModel.find({ teacher: id }).select("class type").lean();
    const compulsoryClasses = subjects.filter(s => s.type !== "elective").map(s => s.class);
    stats.assignedClasses = new Set(subjects.map(s => String(s.class))).size;
    stats.assignedStudents = (await enrollmentModel.distinct("student", { status: "active", $or: [
      { class: { $in: compulsoryClasses }, course: null }, { course: { $in: subjects.map(s => s._id) } },
    ] })).length;
  }
  if (role === "student") {
    const classes = await enrollmentModel.distinct("class", {student:id,status:"active"});
    stats.myClasses = await classModel.find({_id:{$in:classes}}).select("name course semester")
      .populate("course","name").populate("semester","name").sort({name:1}).lean();
  }
  return stats;
}
