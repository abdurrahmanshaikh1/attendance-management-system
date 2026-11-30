import {withAttendanceLock} from "../utils/attendanceLock.js";
import express from "express";
import {randomBytes} from "node:crypto";
import {authMiddleware,requireRole} from "../middlewares/authMiddleware..js";
import {sessionAccess,enrollmentForCourse} from "../middlewares/attendanceAccess.js";
import {attendanceSessionModel} from "../models/session.model.js";
import {attendanceAuditModel} from "../models/attendanceAudit.model.js";
import {attendanceEmailModel} from "../models/attendanceEmail.model.js";
import {courseModel} from "../models/course.model.js";
import {queueAttendanceEmails} from "../services/attendanceEmail.service.js";
import AttendanceService from "../services/attendance.service.js";
import {AppError} from "../utils/errors.js";
const router=express.Router();const staff=requireRole("manager","teacher");const attendance=new AttendanceService();
router.use(authMiddleware);
router.get("/active",requireRole("student"),async(req,res)=>{
 const sessions=await attendanceSessionModel.find({status:"open",method:"qr",qrExpiresAt:{$gt:new Date()}}).populate({path:"lecture",populate:[{path:"class",select:"name"},{path:"course",select:"name class type"},{path:"teacher",select:"firstName lastName"}]});
 const data=[];for(const s of sessions){if(s.lecture?.course&&await enrollmentForCourse(s.lecture.course,req.userId))data.push({_id:s._id,qrToken:s.qrToken,qrExpiresAt:s.qrExpiresAt,radius:s.radius,lecture:s.lecture});}res.json({data});
});
router.post("/:sessionId/refresh",staff,sessionAccess,async(req,res)=>{const s=req.attendanceResource;if(s.status!=="open"||s.method!=="qr"||s.expiresAt&&s.expiresAt<=new Date())throw new AppError("Session ended. Start a new scheduled session.",409);const data=await withAttendanceLock(s._id,()=>attendanceSessionModel.findOneAndUpdate({_id:s._id,status:"open"},{$set:{qrToken:randomBytes(32).toString("hex"),qrExpiresAt:s.expiresAt||new Date(Date.now()+15*60000)}},{returnDocument:"after"}));res.json({data});});
router.post("/:sessionId/email",staff,sessionAccess,async(req,res)=>res.json({data:await queueAttendanceEmails(req.attendanceResource,{retryOnly:req.body.retryOnly===true})}));
router.get("/:sessionId/insights",staff,sessionAccess,async(req,res)=>{
 const [roster,audits,emails]=await Promise.all([attendance.getRoster(req.attendanceResource),attendanceAuditModel.find({session:req.params.sessionId}).select("student outcome warnings review reviewReason createdAt").populate("student","firstName lastName email").sort({createdAt:-1}).limit(100),attendanceEmailModel.find({session:req.params.sessionId}).select("student status error").populate("student","firstName lastName email")]);
 res.json({data:{roster,audits,emails}});
});
router.patch("/:sessionId/review/:auditId",staff,sessionAccess,async(req,res)=>{
 const {review,reason}=req.body;if(!["confirmed","dismissed"].includes(review)||typeof reason!=="string"||reason.trim().length<5)throw new AppError("Choose a review outcome and provide a reason (at least 5 characters).",400);
 const audit=await attendanceAuditModel.findOne({_id:req.params.auditId,session:req.params.sessionId});if(!audit)throw new AppError("Attempt not found.",404);
 if(review==="confirmed")await attendance.manualMark(req.attendanceResource,audit.student,"absent",req.userId);
 audit.review=review;audit.reviewReason=reason.trim().slice(0,500);audit.reviewedBy=req.userId;audit.reviewedAt=new Date();await audit.save();res.json({data:audit});
});
export default router;
