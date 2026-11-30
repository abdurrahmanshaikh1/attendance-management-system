import mongoose from "mongoose";
const schema=new mongoose.Schema({
 session:{type:mongoose.Schema.Types.ObjectId,ref:"attendanceSessions",required:true},
 student:{type:mongoose.Schema.Types.ObjectId,ref:"users",required:true},
 status:{type:String,enum:["pending","queued","accepted","failed","skipped"],default:"pending"},
 providerId:String,error:String,tokenVersion:String,
},{timestamps:true});
schema.index({session:1,student:1},{unique:true});
export const attendanceEmailModel=mongoose.model("attendanceEmails",schema);
