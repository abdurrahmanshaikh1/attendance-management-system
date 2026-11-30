import mongoose from "mongoose";

const classSchema = new mongoose.Schema({
  course: { type:mongoose.Schema.Types.ObjectId,ref:"academicCourses" },
  semester: { type:mongoose.Schema.Types.ObjectId,ref:"semesters" },
  teacher: { type:mongoose.Schema.Types.ObjectId,ref:"users" },
  name:{
    type:String,
    required:true,
    trim:true,
    unique:true
  },
  latitude:{ type:Number, required:true, min:-90, max:90 },
  longitude:{ type:Number, required:true, min:-180, max:180 },
  radius:{ type:Number, required:true, min:1 },
  section:String

}, { timestamps: true });

export const classModel = mongoose.model("classes",classSchema);
