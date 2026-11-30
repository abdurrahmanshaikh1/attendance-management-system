import {attendanceSessionModel} from "../models/session.model.js";
import {attendanceRecordModel} from "../models/attendance.model.js";
import {attendanceAuditModel} from "../models/attendanceAudit.model.js";
import {courseModel} from "../models/course.model.js";
import {enrollmentForCourse} from "../middlewares/attendanceAccess.js";
import {calculateDistance} from "../utils/attendanceHelper.js";
import {AppError} from "../utils/errors.js";

export async function auditAttempt(session,student,context,outcome,extra={}){
 const scope={session,student:{$ne:student}};
 const warnings=[];
 if(session){
  if(context.deviceHash&&await attendanceAuditModel.exists({...scope,deviceHash:context.deviceHash}))warnings.push("shared_device");
  if(context.ipHash&&await attendanceAuditModel.exists({...scope,ipHash:context.ipHash}))warnings.push("shared_ip");
  if(await attendanceAuditModel.countDocuments({session,student,createdAt:{$gt:new Date(Date.now()-600000)}})>=5)warnings.push("repeated_attempts");
 }
 return attendanceAuditModel.create({session,student,...context,outcome,warnings,...extra});
}
export async function verifyLocation({qrToken,latitude,longitude,accuracy,studentId}){
 if(typeof qrToken!=="string"||!/^[a-f0-9]{64}$/.test(qrToken))throw new AppError("Invalid attendance QR code.",400);
 const session=await attendanceSessionModel.findOne({qrToken}).populate({path:"lecture",populate:{path:"class"}});
 if(!session||session.status!=="open"||!session.qrExpiresAt||session.qrExpiresAt<=new Date()||session.expiresAt&&session.expiresAt<=new Date())throw new AppError("QR code expired or session closed.",410);
 const course=await courseModel.findById(session.lecture?.course);
 if(!course||!await enrollmentForCourse(course,studentId))throw new AppError("You are not enrolled in this class.",403);
 if(await attendanceRecordModel.exists({session:session._id,student:studentId}))throw new AppError("Attendance already marked.",409);
 if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw new AppError("A valid GPS location is required.",400);
 const location=session.location?.latitude!==undefined?session.location:session.lecture?.class;
 const radius=session.radius||location?.radius;
 if(!location||![location.latitude,location.longitude,radius].every(Number.isFinite))throw new AppError("Session location is unavailable.",422);
 if(!Number.isFinite(accuracy)||accuracy<=0||accuracy>Math.min(radius,100))throw new AppError(`GPS accuracy is unreliable. Obtain a reading within ${Math.min(radius,100)} metres accuracy.`,422);
 const distance=calculateDistance(latitude,longitude,location.latitude,location.longitude);
 if(distance>radius)throw new AppError(`You are outside the permitted classroom radius (${Math.round(distance)} m away; allowed ${radius} m).`,422);
 return {session,distance,accuracy,radius};
}
export async function recordCheck(data,context,action){
 let session;try{
  if(typeof data.qrToken==="string"&&/^[a-f0-9]{64}$/.test(data.qrToken))session=await attendanceSessionModel.findOne({qrToken:data.qrToken}).select("_id");
  const result=await action();await auditAttempt(session?._id,data.studentId,context,"verified");return result;
 }catch(error){
  const outcome=error.statusCode===409?"duplicate":error.statusCode===410?"expired":error.statusCode===403?"not_enrolled":/outside/.test(error.message)?"outside_radius":/face|photo/i.test(error.message)?"face_failed":/accuracy|GPS/i.test(error.message)?"location_failed":"rejected";
  await auditAttempt(session?._id,data.studentId,context,outcome);throw error;
 }
}
