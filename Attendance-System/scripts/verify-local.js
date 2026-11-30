import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import mongoose from "mongoose";
import express from "express";
import { createCanvas } from "@napi-rs/canvas";

const suffix = randomBytes(6).toString("hex");
const password = randomBytes(18).toString("base64url");
const dbName = `attendance_verify_${suffix}`;
Object.assign(process.env, {
  MONGO_URI: `mongodb://127.0.0.1:27017/${dbName}?directConnection=true`,
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "6379",
  REDIS_PASSWORD: "",
  REDIS_USERNAME: "",
  REDIS_TLS: "false",
  NODE_ENV: "test",
  JWT_SECRET: randomBytes(32).toString("hex"),
  REFRESH_SECRET: randomBytes(32).toString("hex"),
  REFRESH_EXPIRES: "1h",
  CLIENT_ID: "",
  CLIENT_SECRET: "",
  BREVO_API_KEY: "",
  DEMO_ACCOUNT_PASSWORD: password,
});

const testServer = express();
const server = createServer(testServer);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}`;
process.env.FRONTEND_URL = base;

const { default: app } = await import("../src/app.js");
const { connectRedis, redisClient } = await import("../src/config/redis.js");
const { default: User } = await import("../src/models/user.model.js");
const { default: Role } = await import("../src/models/role.model.js");
const { attendanceSessionModel } = await import("../src/models/session.model.js");
const { attendanceRecordModel } = await import("../src/models/attendance.model.js");
const { lectureModel } = await import("../src/models/lecture.model.js");
const { enrollmentModel } = await import("../src/models/enrollment.model.js");
const { verifyFace } = await import("../src/utils/verifyFace.js");
testServer.use(app);

const cookies = new Map();
async function request(method, path, status, role, body, headers = {}) {
  const jar = cookies.get(role) ?? new Map();
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(jar.size ? { Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; ") } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const [name, value] = cookie.split(";")[0].split("=");
    if (value) jar.set(name, value);
    else jar.delete(name);
  }
  if (role) cookies.set(role, jar);
  const result = await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${result.message || response.statusText}`);
  return result;
}

try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await connectRedis();
  assert.deepEqual(await request("GET", "/health", 200), { status: "ok" });
  await Promise.all([attendanceSessionModel.init(), attendanceRecordModel.init(), lectureModel.init(), enrollmentModel.init()]);
  const seed = () => {
    const run = spawnSync(process.execPath, ["scripts/seed-demo.js"], { env: process.env, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
  };
  seed();
  const before = await User.find().select("+password").sort("email");
  await User.updateOne({ email: "student@attendance.example.test" }, { $set: { firstName: "Preserved" } });
  seed();
  const after = await User.find().select("+password").sort("email");
  assert.equal(after.length, 3);
  assert.deepEqual(after.map((user) => [String(user._id), user.password]), before.map((user) => [String(user._id), user.password]));
  assert.equal(after.find((user) => user.email === "student@attendance.example.test").firstName, "Preserved");
  for (const user of after) assert.match(user.password, /^\$2[aby]\$/);
  console.log("PASS seeding is idempotent and preserves profiles");

  const adminRole = await Role.create({ name: "admin", description: "Reserved test role" });
  const additionalTeacher = await User.create({
    firstName: "Other", lastName: "Teacher", email: "other@example.test",
    phoneNumber: "test:other", password, isVerified: true,
    roleId: (await Role.findOne({ name: "teacher" }))._id, faceDescriptor: [],
  });
  await User.create({
    firstName: "Reserved", lastName: "Admin", email: "admin@example.test",
    phoneNumber: "test:admin", password, isVerified: true, roleId: adminRole._id, faceDescriptor: [],
  });

  const accounts = {
    manager: "manager@attendance.example.test", teacher: "teacher@attendance.example.test",
    student: "student@attendance.example.test", admin: "admin@example.test", other: additionalTeacher.email,
  };
  const identities = {};
  await request("POST", "/api/auth/login", 401, undefined, { email: accounts.manager, password: "invalid" });
  for (const [role, email] of Object.entries(accounts)) {
    const { data } = await request("POST", "/api/auth/login", 200, role, { email, password });
    assert.equal(data.user.role.name, role === "other" ? "teacher" : role);
    assert.ok(data.token && data.refreshToken);
    assert.equal(data.user.password, undefined);
    assert.equal(data.user.faceDescriptor, undefined);
    identities[role] = data.user._id;
  }
  const previous = cookies.get("manager").get("refreshToken");
  await request("POST", "/api/auth/refresh", 200, "manager");
  assert.notEqual(cookies.get("manager").get("refreshToken"), previous);
  await request("POST", "/api/auth/refresh", 401, undefined, undefined, { Cookie: `refreshToken=${previous}` });
  await request("GET", "/api/auth/me", 200, "manager");
  for (const role of ["teacher", "student", "admin"]) {
    await request("POST", "/api/class/create", 403, role, {});
    await request("GET", "/api/auth/manager-summary", 403, role);
  }
  await request("GET", "/api/course/mycourses", 403, "admin");
  await request("GET", "/api/role", 200, "manager");
  console.log("PASS login, token rotation, role boundaries and Admin isolation");

  const today = new Date().toISOString().slice(0, 10);
  const {data:program}=await request("POST","/api/academic/courses",201,"manager",{name:"Verification degree",code:"VERIFY"});
  const { data: semester } = await request("POST", "/api/semester/create", 201, "manager", {course:program._id,name:"Verification semester",startDate:today,endDate:new Date(Date.now()+86400000).toISOString().slice(0,10)});
  const { data: classroom } = await request("POST", "/api/class/create", 201, "manager", {course:program._id,semester:semester._id,name:"Verification classroom",section:"A",latitude:23.25,longitude:77.4,radius:100});
  const { data: course } = await request("POST", "/api/course/create", 201, "manager", {
    name: "Verification course", code: "VER101", class: classroom._id, teacher: identities.teacher, semester: semester._id,
  });
  await request("POST", "/api/enrollment", 201, "manager", { student: identities.student, classId: classroom._id });
  await request("GET", `/api/enrollment/course/${course._id}/attendance`, 404, "other");
  const { data: rosterBefore } = await request("GET", `/api/enrollment/course/${course._id}/attendance`, 200, "teacher");
  assert.equal(rosterBefore.length, 1);
  assert.equal(rosterBefore[0].student.password, undefined);
  assert.equal(rosterBefore[0].student.faceDescriptor, undefined);
  await request("POST", "/api/timetable/create", 201, "manager", {
    course: course._id, semester: semester._id, dayOfWeek: new Date(today).getUTCDay(), startTime: "10:00", endTime: "11:00",
  });
  const { data: lectureRequest } = await request("POST", "/api/lecture/request", 201, "teacher", {
    course: course._id, type: "extra", reason: "Extra review class",
    requestedDate: today, requestedStartTime: "14:00", requestedEndTime: "15:00",
  });
  await request("PATCH", `/api/lecture/requests/${lectureRequest._id}`, 403, "teacher", { status: "approved" });
  await request("PATCH", `/api/lecture/requests/${lectureRequest._id}`, 200, "manager", { status: "approved" });
  const first = await request("POST", "/api/timetable/generatelectures", 201, "manager", { semesterId: semester._id });
  const again = await request("POST", "/api/timetable/generatelectures", 201, "manager", { semesterId: semester._id });
  assert.equal(first.count, 1);
  assert.equal(again.count, 0);
  const lecture = await lectureModel.findOne({ course: course._id, type: "regular" });
  const { data: session } = await request("POST", "/api/session/start", 201, "teacher", { lectureId: lecture._id, method: "qr",latitude:23.25,longitude:77.4,accuracy:5,radius:100,durationMinutes:15 });
  assert.match(session.qrToken, /^[a-f0-9]{64}$/);
  await request("POST", "/api/attendance/markattendance", 400, "student", { qrToken: session.qrToken });
  await request("POST", "/api/attendance/markattendance", 422, "student", { qrToken: session.qrToken, latitude: 90, longitude: 10, accuracy:5 });
  await request("POST", "/api/attendance/markattendance", 422, "student", { qrToken: session.qrToken, latitude: 23.25, longitude: 77.4, accuracy:5 });
  await request("GET", `/api/attendance/roster/${session._id}`, 404, "other");
  await request("POST", `/api/session/${session._id}/close`, 404, "other");
  await request("POST", `/api/attendance/${session._id}/markmanual`, 403, "student", { studentId: identities.student, status: "present" });
  const { data: roster } = await request("GET", `/api/attendance/roster/${session._id}`, 200, "teacher");
  assert.equal(roster[0].status, "unmarked");
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: marked } = await request("PUT", `/api/attendance/session/${session._id}/mark-all`, 200, "teacher");
    assert.equal(marked.length, 1);
    assert.equal(marked[0].student._id, identities.student);
    assert.equal(marked[0].status, "present");
  }
  await request("POST", `/api/attendance/${session._id}/markmanual`, 200, "teacher", { studentId: identities.student, status: "absent" });
  await request("POST", `/api/attendance/${session._id}/markmanual`, 200, "teacher", { studentId: identities.student, status: "present" });
  await request("POST", "/api/attendance/markattendance", 409, "student", { qrToken: session.qrToken, latitude: 23.25, longitude: 77.4, accuracy:5 });
  await request("POST", `/api/session/${session._id}/close`, 200, "teacher");
  const { data: managerLectures } = await request("GET", `/api/lecture/semester/${semester._id}`, 200, "manager");
  assert.equal(managerLectures.find((row) => row._id === String(lecture._id)).attendanceSessionId, session._id);
  const { data: history } = await request("GET", `/api/attendance/getmyattendance/${course._id}`, 200, "student");
  assert.equal(history.history[0].status, "present");
  assert.equal(history.percentage, 100);
  const { data: report } = await request("GET", `/api/enrollment/course/${course._id}/attendance`, 200, "manager");
  assert.equal(report[0].attendancePercentage, 100);
  await assert.rejects(verifyFace(createCanvas(320, 240).toDataURL("image/png"), new Array(128).fill(0)),
    { message: "Keep exactly one face in the camera frame." });
  console.log("PASS academic setup, QR rules, face model inference, manual attendance, history and reports");

  for (const role of Object.keys(accounts)) {
    const expired = cookies.get(role).get("token");
    await request("POST", "/api/auth/logout", 200, role);
    await request("GET", "/api/auth/me", 401, undefined, undefined, { Authorization: `Bearer ${expired}` });
  }
  console.log("PASS logout revokes sessions");
} finally {
  if (redisClient.isReady) {
    await Promise.allSettled([...cookies.keys()].map((role) => request("POST", "/api/auth/logout", 200, role)));
    redisClient.destroy();
  }
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
  server.close();
}
