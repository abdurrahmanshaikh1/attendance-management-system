import axios from "axios";
import config from "../config/environment.js";
import {getEmailQueue} from "../queues/emailQueue.js";
import {attendanceEmailModel} from "../models/attendanceEmail.model.js";
import {attendanceSessionModel} from "../models/session.model.js";
import {lectureModel} from "../models/lecture.model.js";
import MongoEnrollmentRepository from "../repositories/implementations/mongoEnrollRepository.js";
import User from "../models/user.model.js";
import {AppError} from "../utils/errors.js";
export async function queueAttendanceEmails(session,{retryOnly=false}={}){
 if(session.status!=="open"||session.method!=="qr"||session.qrExpiresAt<=new Date())throw new AppError("Only an active QR session can send attendance links.",409);
 const lecture=await lectureModel.findById(session.lecture);
 const enrollments=await new MongoEnrollmentRepository().getEnrolledStudents(lecture.course);
 let queued=0,skipped=0;
 for(const {student} of enrollments){
  const row=await attendanceEmailModel.findOneAndUpdate({session:session._id,student:student._id},{$setOnInsert:{status:"pending"}},{upsert:true,returnDocument:"after"});
  if(retryOnly&&!["failed","pending"].includes(row.status))continue;
  if(/@[^@]*\.test$/i.test(student.email)){await row.updateOne({status:"skipped",error:"Reserved sample address; email not sent."});skipped++;continue;}
  if(!config.BREVO_API_KEY||!config.BREVO_SENDER_EMAIL){await row.updateOne({status:"failed",error:"Brevo is not configured"});continue;}
  try{
   await getEmailQueue().add("attendance-mail",{deliveryId:String(row._id)},{attempts:3,backoff:{type:"exponential",delay:2000},removeOnComplete:100,removeOnFail:100});
   await row.updateOne({status:"queued",error:null});queued++;
  }catch{await row.updateOne({status:"failed",error:"Queue unavailable"});}
 }
 return {queued,skipped};
}
export async function sendAttendanceEmail({deliveryId}){
 const row=await attendanceEmailModel.findById(deliveryId);if(!row)return;
 const [session,student]=await Promise.all([attendanceSessionModel.findById(row.session),User.findById(row.student)]);
 try{
  if(!session||session.status!=="open"||session.qrExpiresAt<=new Date())throw new Error("Session expired before delivery");
  if(!student||/@[^@]*\.test$/i.test(student.email))throw new Error("Reserved or unavailable recipient");
  if(!config.BREVO_API_KEY||!config.BREVO_SENDER_EMAIL)throw new Error("Brevo configuration is incomplete");
  const lecture=await lectureModel.findById(session.lecture).populate("class","name").populate("teacher","firstName lastName").populate("course","name");
  const url=new URL("/attendance",config.FRONTEND_URL);url.hash=new URLSearchParams({token:session.qrToken}).toString();
  const result=await axios.post("https://api.brevo.com/v3/smtp/email",{sender:{name:"AttendAI Campus",email:config.BREVO_SENDER_EMAIL},to:[{email:student.email}],subject:`Attendance: ${lecture.class.name}`,textContent:`${lecture.class.name}\nSubject: ${lecture.course.name}\nTeacher: ${lecture.teacher.firstName} ${lecture.teacher.lastName}\nLecture date: ${lecture.date.toISOString().slice(0,10)}\nSession: ${session._id}\nExpires: ${session.qrExpiresAt.toISOString()}\n\nOpen attendance: ${url.href}\n\nSign in to your verified student account. Location and face verification are required. This link grants no account access.`},{timeout:10000,headers:{"api-key":config.BREVO_API_KEY}});
  await row.updateOne({status:"accepted",providerId:result.data.messageId,error:null});
  return {messageId:result.data.messageId};
 }catch(error){await row.updateOne({status:"failed",error:error.response?`Provider rejected request (${error.response.status})`:"Delivery unavailable or session expired"});throw new Error("Attendance email delivery failed");}
}
