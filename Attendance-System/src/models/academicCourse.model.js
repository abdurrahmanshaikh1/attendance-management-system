import mongoose from "mongoose";
// Degree programmes are distinct from the legacy `course` collection of taught subjects.
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  code: { type: String, required: true, trim: true, uppercase: true, unique: true, maxlength: 20 },
  description: { type: String, maxlength: 1000 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
}, { timestamps: true });
export const academicCourseModel = mongoose.model("academicCourses", schema);
