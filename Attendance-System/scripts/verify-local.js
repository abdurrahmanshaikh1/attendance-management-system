import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import mongoose from "mongoose";
import express from "express";
import axios from "axios";
import { createCanvas } from "@napi-rs/canvas";

const suffix = randomBytes(6).toString("hex");
const password = randomBytes(18).toString("base64url");
const dbName = `attendance_verify_${suffix}`;
Object.assign(process.env, {
  MONGO_URI: `mongodb://127.0.0.1:27017/${dbName}?directConnection=true`,
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "6379",
  REDIS_URL: "",
  REDIS_PASSWORD: "",
  REDIS_USERNAME: "",
  REDIS_TLS: "false",
  NODE_ENV: "test",
  JWT_SECRET: randomBytes(32).toString("hex"),
  REFRESH_SECRET: randomBytes(32).toString("hex"),
  REFRESH_EXPIRES: "1h",
  CLIENT_ID: "",
  CLIENT_SECRET: "",
  BREVO_API_KEY: "integration-test-only",
  BREVO_SENDER_EMAIL: "sender@example.test",
  EMAIL_QUEUE_PREFIX: `attendance-verify-${suffix}`,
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
const { getEmailQueue } = await import("../src/queues/emailQueue.js");
const { startEmailWorker } = await import("../src/workers/emailWorker.js");
testServer.use(app);

const verificationMessages = [];
axios.defaults.adapter = async (config) => {
  assert.equal(config.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(config.headers.get("api-key"), "integration-test-only");
  verificationMessages.push(JSON.parse(config.data));
  return { data: {}, status: 201, statusText: "Created", headers: {}, config };
};
let verificationWorker;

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
  const seed = (seedPassword) => {
    const run = spawnSync(process.execPath, ["scripts/seed-demo.js"], {
      env: { ...process.env, DEMO_ACCOUNT_PASSWORD: seedPassword },
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
  };
  seed(password);
  const before = await User.find().select("+password").sort("email");
  await User.updateOne({ email: "student@attendance.example.test" }, { $set: { firstName: "Preserved" } });
  seed(randomBytes(18).toString("base64url"));
  const after = await User.find().select("+password").sort("email");
  assert.equal(after.length, 3);
  assert.deepEqual(after.map((user) => [String(user._id), user.password]), before.map((user) => [String(user._id), user.password]));
  assert.equal(after.find((user) => user.email === "student@attendance.example.test").firstName, "Preserved");
  for (const user of after) assert.match(user.password, /^\$2[aby]\$/);
  console.log("PASS seeding is idempotent and preserves profiles and passwords");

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
  const afterLogin = await User.find({ _id: { $in: before.map(({ _id }) => _id) } }).select("+password").sort("email");
  assert.deepEqual(afterLogin.map(({ password: hash }) => hash), before.map(({ password: hash }) => hash));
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

  const invite = {
    firstName: "Verification", lastName: "Invite", email: `invite-${suffix}@example.com`,
    phoneNumber: `test:invite:${suffix}`, role: "student",
  };
  await request("POST", "/api/auth/register", 400, undefined, { ...invite, password });
  await request("POST", "/api/auth/verify", 400, undefined, { token: "invalid" });
  verificationWorker = startEmailWorker();
  await verificationWorker.waitUntilReady();
  const jobCompleted = once(verificationWorker, "completed", { signal: AbortSignal.timeout(15000) });
  jobCompleted.catch(() => {});
  const registered = await request("POST", "/api/people", 201, "manager", invite);
  assert.equal(registered.data.isVerified, false);
  assert.equal(registered.verificationQueued, true);
  await request("POST", "/api/people", 409, "manager", invite);
  const inviteCredentials = { email: invite.email, password: registered.initialPassword };
  await request("POST", "/api/auth/login", 200, "invited", inviteCredentials);
  await request("GET", "/api/attendance/dashboard", 403, "invited");
  await jobCompleted;
  assert.equal(verificationMessages.length, 1);
  const message = verificationMessages[0];
  assert.equal(message.to[0].email, invite.email);
  const verificationLink = new URL(message.textContent.trim().split(/\s+/).at(-1));
  assert.equal(verificationLink.origin, base);
  assert.match(verificationLink.pathname, /^\/user-verification\/[^/]+$/);
  await request("POST", "/api/auth/verify", 200, undefined, { token: decodeURIComponent(verificationLink.pathname.split("/").at(-1)) });
  await request("POST", "/api/auth/login", 200, "invited", inviteCredentials);
  await request("GET", "/api/attendance/dashboard", 200, "invited");
  console.log("PASS invited account, duplicate prevention, required verification, Redis worker, and signed email link (provider transport intercepted)");

  // The vector tests enrollment storage and API validation. Camera inference is tested separately.
  const descriptor = Array.from({ length: 128 }, (_, index) => index / 128);
  const signup = {
    firstName: "Self", lastName: "Registration", email: `signup-${suffix}@example.test`,
    phoneNumber: `test:signup:${suffix}`, password, faceDescriptor: descriptor, role: "manager",
  };
  const selfSignupEmail = once(verificationWorker, "completed", { signal: AbortSignal.timeout(15000) });
  selfSignupEmail.catch(() => {});
  const { data: { user: signupAccount } } = await request("POST", "/api/auth/register", 201, undefined, signup);
  assert.equal(signupAccount.isVerified, false);
  assert.equal(signupAccount.role, null);
  assert.equal(signupAccount.hasFaceDescriptor, true);
  assert.equal(signupAccount.faceDescriptor, undefined);
  assert.equal(signupAccount.password, undefined);
  await request("POST", "/api/auth/register", 409, undefined, signup);
  await selfSignupEmail;
  const signupMessage = verificationMessages.find((entry) => entry.to[0].email === signup.email);
  assert.ok(signupMessage, "Self-registration must queue a verification email");
  const signupLink = new URL(signupMessage.textContent.trim().split(/\s+/).at(-1));
  await request("POST", "/api/auth/verify", 200, undefined, { token: decodeURIComponent(signupLink.pathname.split("/").at(-1)) });
  const { data: { user: verifiedSignup } } = await request("POST", "/api/auth/login", 200, "signup", { email: signup.email, password });
  assert.equal(verifiedSignup.isVerified, true);
  assert.equal(verifiedSignup.role, null);
  await request("GET", "/api/attendance/dashboard", 403, "signup");
  console.log("PASS self-registration stores face enrollment, sends a signed link and requires an assigned role");
  const previousAccess = cookies.get("invited").get("token");
  const previousRefresh = cookies.get("invited").get("refreshToken");
  const newPassword = randomBytes(18).toString("base64url");
  await request("POST", "/api/auth/change-password", 401, "invited", { currentPassword: "wrong password", newPassword });
  await request("POST", "/api/auth/change-password", 200, "invited", { currentPassword: inviteCredentials.password, newPassword });
  await request("GET", "/api/auth/me", 401, undefined, undefined, { Authorization: `Bearer ${previousAccess}` });
  await request("POST", "/api/auth/refresh", 401, undefined, undefined, { Cookie: `refreshToken=${previousRefresh}` });
  await request("POST", "/api/auth/login", 401, undefined, inviteCredentials);
  await request("POST", "/api/auth/login", 200, "invited", { email: invite.email, password: newPassword });
  console.log("PASS authenticated password change revokes old access and refresh tokens");

  const preResetAccess = cookies.get("invited").get("token");
  const preResetRefresh = cookies.get("invited").get("refreshToken");
  const resetMail = once(verificationWorker, "completed", { signal: AbortSignal.timeout(15000) });
  resetMail.catch(() => {});
  const unknownEmail = await request("POST", "/api/auth/forgot-password", 202, undefined, { email: "unknown@example.test" });
  assert.deepEqual(
    await request("POST", "/api/auth/forgot-password", 202, undefined, { email: invite.email }),
    unknownEmail,
  );
  await resetMail;
  const resetMessage = verificationMessages.find((message) => message.subject === "Reset your attendance password");
  assert.equal(resetMessage?.to[0].email, invite.email);
  const resetLink = new URL(resetMessage.textContent.trim().split(/\s+/).at(-1));
  assert.equal(resetLink.origin, base);
  assert.match(resetLink.pathname, /^\/reset-password\/[^/]+$/);
  const resetToken = decodeURIComponent(resetLink.pathname.split("/").at(-1));
  const replacementPassword = randomBytes(18).toString("base64url");
  await request("POST", "/api/auth/reset-password", 400, undefined, { token: resetToken, newPassword: "short" });
  await request("POST", "/api/auth/verify", 400, undefined, { token: resetToken });
  await request("POST", "/api/auth/reset-password", 200, undefined, { token: resetToken, newPassword: replacementPassword });
  await request("POST", "/api/auth/reset-password", 400, undefined, { token: resetToken, newPassword: newPassword });
  await request("GET", "/api/auth/me", 401, undefined, undefined, { Authorization: `Bearer ${preResetAccess}` });
  await request("POST", "/api/auth/refresh", 401, undefined, undefined, { Cookie: `refreshToken=${preResetRefresh}` });
  await request("POST", "/api/auth/login", 401, undefined, { email: invite.email, password: newPassword });
  await request("POST", "/api/auth/login", 200, "invited", { email: invite.email, password: replacementPassword });
  await verificationWorker.close();
  verificationWorker = undefined;
  console.log("PASS emailed password reset is single-use, scoped to password reset, and revokes old sessions");

  const today = new Date().toISOString().slice(0, 10);
  const leaveInput = { startDate: today, endDate: today, reason: "Campus appointment" };
  const { data: leave } = await request("POST", "/api/leaves", 201, "student", leaveInput);
  await request("POST", "/api/leaves", 409, "student", leaveInput);
  await request("PATCH", `/api/leaves/${leave._id}`, 403, "student", { status: "approved", reason: "Approved" });
  const { data: approvedLeave } = await request("PATCH", `/api/leaves/${leave._id}`, 200, "manager", { status: "approved", reason: "Approved" });
  assert.equal(approvedLeave.status, "approved");
  assert.equal((await request("GET", "/api/leaves", 200, "student")).data[0].status, "approved");
  assert.equal((await request("GET", "/api/leaves", 200, "teacher")).data.length, 0);
  console.log("PASS leave submission, overlap validation, manager approval and private records");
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
  const { data: rotatedSession } = await request("POST", `/api/session/${session._id}/refresh`, 200, "teacher");
  assert.notEqual(rotatedSession.qrToken, session.qrToken);
  const locationInput = { latitude: 23.25, longitude: 77.4, accuracy: 5 };
  await request("POST", "/api/attendance/preflight", 410, "student", { ...locationInput, qrToken: session.qrToken });
  const qrToken = rotatedSession.qrToken;
  const { data: preflight } = await request("POST", "/api/attendance/preflight", 200, "student", { ...locationInput, qrToken });
  assert.equal(preflight.distance, 0);
  assert.equal(preflight.radius, 100);
  await request("POST", "/api/attendance/preflight", 422, "student", { ...locationInput, qrToken, accuracy: 101 });
  await request("POST", "/api/attendance/markattendance", 400, "student", { qrToken });
  await request("POST", "/api/attendance/markattendance", 422, "student", { qrToken, latitude: 90, longitude: 10, accuracy: 5 });
  await request("POST", "/api/attendance/markattendance", 422, "student", { ...locationInput, qrToken });
  await request("POST", "/api/auth/enroll-face", 403, "teacher", { password, faceDescriptor: descriptor });
  await request("POST", "/api/auth/enroll-face", 400, "student", { password, faceDescriptor: [] });
  await request("POST", "/api/auth/enroll-face", 401, "student", { password: "wrong password", faceDescriptor: descriptor });
  await request("POST", "/api/auth/enroll-face", 200, "student", { password, faceDescriptor: descriptor });
  const { data: { user: enrolledStudent } } = await request("GET", "/api/auth/me", 200, "student");
  assert.equal(enrolledStudent.hasFaceDescriptor, true);
  assert.equal(enrolledStudent.faceDescriptor, undefined);
  await request("POST", "/api/auth/enroll-face", 409, "student", { password, faceDescriptor: descriptor });
  console.log("PASS profile face enrollment requires the student password and prevents replacement");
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
  await request("POST", "/api/attendance/markattendance", 409, "student", { ...locationInput, qrToken });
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
  await verificationWorker?.close();
  const queue = getEmailQueue();
  try {
    await queue.obliterate({ force: true });
  } finally {
    await queue.close();
  }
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
