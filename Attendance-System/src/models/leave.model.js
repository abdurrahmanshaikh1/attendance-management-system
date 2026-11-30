import mongoose from "mongoose";
const schema=new mongoose.Schema({
 applicant:{type:mongoose.Schema.Types.ObjectId,ref:"users",required:true},
 startDate:{type:Date,required:true},endDate:{type:Date,required:true},reason:{type:String,required:true,maxlength:1000},
 status:{type:String,enum:["pending","approved","rejected"],default:"pending"},
 reviewedBy:{type:mongoose.Schema.Types.ObjectId,ref:"users"},reviewReason:String,
},{timestamps:true});
export const leaveModel=mongoose.model("leaveRequests",schema);
