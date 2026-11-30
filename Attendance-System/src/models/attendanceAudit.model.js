import mongoose from "mongoose";
const schema=new mongoose.Schema({
 session:{type:mongoose.Schema.Types.ObjectId,ref:"attendanceSessions",index:true},
 student:{type:mongoose.Schema.Types.ObjectId,ref:"users",required:true},
 outcome:{type:String,required:true},ipHash:String,deviceHash:String,
 warnings:[String],distance:Number,accuracy:Number,
 review:{type:String,enum:["pending","dismissed","confirmed"],default:"pending"},
 reviewedBy:{type:mongoose.Schema.Types.ObjectId,ref:"users"},reviewReason:String,reviewedAt:Date,
 expiresAt:{type:Date,default:()=>new Date(Date.now()+30*86400000),expires:0},
},{timestamps:true});
schema.index({session:1,deviceHash:1,student:1});
schema.index({session:1,ipHash:1,student:1});
export const attendanceAuditModel=mongoose.model("attendanceAudits",schema);
