import mongoose from "mongoose";
import { createHash, randomBytes } from "node:crypto";
import User from "../src/models/user.model.js";
import Role from "../src/models/role.model.js";
import { academicCourseModel as Program } from "../src/models/academicCourse.model.js";
import { semesterModel as Semester } from "../src/models/semester.model.js";
import { classModel as Class } from "../src/models/class.model.js";
import { courseModel as Subject } from "../src/models/course.model.js";
import { enrollmentModel as Enrollment } from "../src/models/enrollment.model.js";
import { lectureModel as Lecture } from "../src/models/lecture.model.js";
import { attendanceSessionModel as Session } from "../src/models/session.model.js";
import { attendanceRecordModel as Record } from "../src/models/attendance.model.js";

const programs = [
  ["CSE", "B.Tech Computer Science and Engineering", "Programming for Problem Solving", "Data Structures"],
  ["IT", "B.Tech Information Technology", "Engineering Mathematics", "Database Management Systems"],
  ["ME", "B.Tech Mechanical Engineering", "Engineering Physics", "Thermodynamics"],
  ["CE", "B.Tech Civil Engineering", "Engineering Chemistry", "Structural Mechanics"],
  ["EE", "B.Tech Electrical Engineering", "Circuit Theory", "Electrical Machines"],
  ["BPH", "Bachelor of Pharmacy", "Human Anatomy and Physiology", "Pharmacology"],
];
const given = ["Mira", "Nalin", "Tara", "Arin", "Kiara", "Dev", "Leela", "Ishan", "Sana", "Ravi", "Meera", "Kabir"];
const key = value => new mongoose.Types.ObjectId(createHash("sha256").update("attendance-academic-demo-v1/" + value).digest("hex").slice(0, 24));
async function ensure(Model, label, fields) {
  const id = key(label);
  if (!await Model.exists({ _id: id })) await Model.create({ ...fields, _id: id });
  return id;
}
await mongoose.connect("mongodb://127.0.0.1:27017/attendance_development?directConnection=true");
try {
  const managerRole = await Role.findOne({name:"manager"}).orFail();
  const manager = await User.findOne({roleId:managerRole._id,isVerified:true}).select("_id").orFail();
  const roles = {};
  for (const name of ["teacher","student"]) roles[name] = (await Role.findOne({name}).orFail())._id;
  let index = 0;
  for (const [code, name, first, second] of programs) {
    const course = await ensure(Program, code, {code:"DEMO-"+code,name,createdBy:manager._id});
    for (let n=1;n<=8;n++) {
      const startDate=new Date(Date.UTC(2026, 6+(n-1)*6, 1));
      const semester=await ensure(Semester,code+"/sem/"+n,{course,name:"Semester "+n,startDate,endDate:new Date(Date.UTC(2026,12+(n-1)*6,0)),status:n===1?"active":"upcoming",createdBy:manager._id});
      if (n>2) continue;
      const ids={};
      for (const role of ["teacher","student"]) {
        const label=code+"/"+n+"/"+role;
        ids[role]=await ensure(User,label,{firstName:given[index],lastName:role==="teacher"?"Aster":"Vale",email:"demo."+code.toLowerCase()+n+"."+role+"@example.test",phoneNumber:"demo-academic:"+label,roleId:roles[role],isSample:true,isVerified:true,password:randomBytes(32).toString("hex"),faceDescriptor:[]});
      }
      const label=code+"/"+n;
      const cls=await ensure(Class,label+"/class",{course,semester,teacher:ids.teacher,name:"Demo "+code+" "+n+"A",section:"A",latitude:19.07,longitude:72.87,radius:50});
      const subject=await ensure(Subject,label+"/subject",{class:cls,semester,teacher:ids.teacher,createdBy:manager._id,name:n===1?first:second,code:"DEMO-"+code+n,type:"compulsory"});
      await ensure(Enrollment,label+"/enrollment",{student:ids.student,class:cls,course:null,enrolledBy:manager._id});
      if(n===1) for(let day=0;day<5;day++){
        const date=new Date(Date.UTC(2026,10,23+day));
        const lesson=await ensure(Lecture,label+"/lecture/"+day,{course:subject,class:cls,teacher:ids.teacher,semester,date,startTime:"09:00",endTime:"10:00",status:"completed",topic:first});
        const session=await ensure(Session,label+"/session/"+day,{lecture:lesson,class:cls,teacher:ids.teacher,method:"manual",status:"closed",startedAt:new Date(+date+9*3600000),closedAt:new Date(+date+10*3600000)});
        await ensure(Record,label+"/record/"+day,{session,lecture:lesson,student:ids.student,status:(index+day)%5===0?"absent":"present",markedBy:"manual",markedAt:new Date(+date+10*3600000)});
      }
      index++;
    }
  }
  console.log("Verified 6 programs, 48 semesters, 12 classes, 12 subjects, 24 fictional accounts and 30 attendance records.");
} finally { await mongoose.disconnect(); }
