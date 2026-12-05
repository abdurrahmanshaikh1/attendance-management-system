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
function localServicePort(key, fallback) {
  const port = Number(process.env[key] ?? fallback);
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, `Invalid ${key}`);
  return String(port);
}

const dbName = `attendance_verify_${suffix}`;
Object.assign(process.env, {
  MONGO_URI: `mongodb://127.0.0.1:${localServicePort("TEST_MONGO_PORT", 27017)}/${dbName}?directConnection=true`,
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: localServicePort("TEST_REDIS_PORT", 6379),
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
const { default: AuthorizedMember } = await import("../src/models/authorizedMember.model.js");
const { emailVerificationToken } = await import("../src/services/sessionAuth.service.js");
const { ensureRoleDefinitions } = await import("../src/services/roleDefinitions.service.js");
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
  const result = response.status === 204 ? {} : await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${result.message || response.statusText}`);
  return result;
}

try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await connectRedis();
  assert.deepEqual(await request("GET", "/health", 200), { status: "ok" });
  await Promise.all([attendanceSessionModel.init(), attendanceRecordModel.init(), lectureModel.init(), enrollmentModel.init()]);
  const originalManagerRole = await Role.create({ name: "manager", description: "Pre-existing Manager definition" });
  await Promise.all([ensureRoleDefinitions(), ensureRoleDefinitions()]);
  const createdRoles = await Role.find().sort("name").lean();
  assert.deepEqual(createdRoles.map(({ name }) => name), ["admin", "manager", "student", "teacher"]);
  assert.equal(String(createdRoles[1]._id), String(originalManagerRole._id));
  assert.equal(createdRoles[1].description, originalManagerRole.description);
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

  const adminRole = await Role.findOne({ name: "admin" });
  const originalRoles = await Role.find().sort("name").lean();
  await Promise.all([ensureRoleDefinitions(), ensureRoleDefinitions()]);
  assert.deepEqual(await Role.find().sort("name").lean(), originalRoles);
  await assert.rejects(Role.create({ name: "Teacher", description: "Duplicate role" }), { code: 11000 });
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
  const roleTarget = `/api/auth/${identities.other}/role`;
  await request("PUT", roleTarget, 403, "teacher", { roleId: "manager" });
  await request("PUT", roleTarget, 403, "student", { roleId: "manager" });
  for (const name of ["student", "manager", "teacher"]) {
    await request("PUT", roleTarget, 200, "manager", { roleId: name });
    await request("GET", "/api/auth/me", 401, "other");
    const { data: { user } } = await request("POST", "/api/auth/login", 200, "other", { email: accounts.other, password });
    assert.equal(user._id, identities.other);
    assert.equal(user.isVerified, true);
    assert.equal(user.role.name, name);
  }
  await request("PUT", roleTarget, 403, "manager", { roleId: "admin" });
  await request("PUT", roleTarget, 403, "teacher", { roleId: "teacher" });
  await request("PUT", roleTarget, 403, "teacher", { roleId: "student" });
  await request("PUT", `/api/auth/${identities.teacher}/role`, 403, "teacher", { roleId: "student" });
  await request("DELETE", roleTarget, 403, "teacher");
  await request("GET", "/api/people", 403, "student");
  await request("GET", "/api/people", 403, "admin");
  await request("GET", "/api/people?role=teacher", 403, "teacher");
  assert.ok((await request("GET", "/api/people", 200, "teacher")).data.every(person => person.role.name === "student"));
  await request("DELETE", `/api/auth/${identities.manager}/role`, 403, "manager");
  for (const [role, expected] of [["manager", ["manager"]], ["admin", ["admin"]]]) {
    const { data: { user } } = await request("GET", "/api/auth/me", 200, role);
    assert.deepEqual(user.roles, expected);
  }
  const managerRole = await Role.findOne({ name: "manager" });
  await request("PUT", roleTarget, 200, "manager", { roleId: "manager" });
  await request("POST", "/api/auth/login", 200, "other", { email: accounts.other, password });
  for (const [primary, secondary, expected] of [
    ["manager", adminRole, ["manager", "admin"]],
    ["admin", managerRole, ["admin", "manager"]],
  ]) {
    // Grant and revoke while the original session is active. The server must read live roles.
    await User.updateOne({ _id: identities[primary] }, { $set: { secondaryRoleId: secondary._id } });
    assert.deepEqual((await request("POST", "/api/auth/refresh", 200, primary)).data.user.roles, expected);
    assert.deepEqual((await request("GET", "/api/auth/me", 200, primary)).data.user.roles, expected);
    await request("GET", "/api/role", 200, primary);
    await request("GET", "/api/attendance/dashboard", 200, primary);
    await request("GET", "/api/course/mycourses", 403, primary);
    await request("GET", "/api/session/active", 403, primary);
    await request("PUT", "/api/auth/" + identities[primary] + "/role", 403, "other", { roleId: "teacher" });
    await User.updateOne({ _id: identities[primary] }, { $unset: { secondaryRoleId: "" } });
    assert.deepEqual((await request("GET", "/api/auth/me", 200, primary)).data.user.roles, [primary]);
    await request("GET", "/api/role", primary === "manager" ? 200 : 403, primary);
  }
  await request("PUT", roleTarget, 200, "manager", { roleId: "teacher" });
  await User.updateOne({ _id: identities.admin }, { $set: { secondaryRoleId: managerRole._id } });
  await request("DELETE", `/api/auth/${identities.manager}/role`, 409, "admin");
  await User.updateOne({ _id: identities.admin }, { $unset: { secondaryRoleId: "" } });
  await request("POST", "/api/auth/login", 200, "other", { email: accounts.other, password });
  await User.updateOne({ _id: identities.teacher }, { $set: { secondaryRoleId: adminRole._id } });
  assert.deepEqual((await request("GET", "/api/auth/me", 200, "teacher")).data.user.roles, ["teacher"]);
  await User.updateOne({ _id: identities.teacher }, { $unset: { secondaryRoleId: "" } });
  console.log("PASS Manager-only, Admin-only and combined access, live role changes, session refresh and role boundaries");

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
  assert.equal(registered.data.role, null);
  await request("PUT", `/api/auth/${registered.data._id}/role`, 409, "manager", { roleId: "student" });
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
  await request("POST", "/api/auth/verify", 200, undefined, { token: decodeURIComponent(verificationLink.pathname.split("/").at(-1)), password: inviteCredentials.password });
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
  const signupToken = decodeURIComponent(signupLink.pathname.split("/").at(-1));
  await request("POST", "/api/auth/verify", 428, undefined, { token: signupToken });
  await request("POST", "/api/auth/verify", 400, undefined, { token: signupToken, password: "wrong-password" });
  assert.equal((await request("POST", "/api/auth/verify", 200, undefined, { token: signupToken, password })).pendingAccess, true);
  const { data: { user: verifiedSignup } } = await request("POST", "/api/auth/login", 200, "signup", { email: signup.email, password });
  assert.equal(verifiedSignup.isVerified, true);
  assert.equal(verifiedSignup.role, null);
  await request("GET", "/api/attendance/dashboard", 403, "signup");
  const teacherGrant = await request("POST", "/api/people/assign-student", 200, "teacher", { email: signup.email.toUpperCase() });
  assert.equal(teacherGrant.data.role.name, "student");
  await request("DELETE", `/api/auth/${signupAccount._id}/role`, 200, "manager");
  await request("POST", "/api/people/assign-student", 403, "teacher", { email: signup.email });
  const directory = await request("GET", `/api/people?search=${encodeURIComponent(signup.email)}`, 200, "manager");
  assert.equal(directory.data[0].status, "revoked");
  assert.equal(directory.data[0].faceDescriptor, undefined);
  assert.equal(directory.data[0].password, undefined);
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
  await request("POST", "/api/auth/enroll-face", 400, "student", { password, faceDescriptor: new Array(128).fill(0) });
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
  const blankPhoto = createCanvas(320, 240).toDataURL("image/png");
  await assert.rejects(verifyFace(blankPhoto, new Array(128).fill(0)), { statusCode: 409 });
  await assert.rejects(verifyFace(blankPhoto, [...descriptor.slice(0, -1), NaN]), { statusCode: 409 });
  await assert.rejects(verifyFace(blankPhoto.replace("image/png", "image/jpeg"), descriptor), { statusCode: 400 });
  await assert.rejects(verifyFace("data:image/png;base64,aGVsbG8=", descriptor), { statusCode: 400 });
  await assert.rejects(verifyFace(createCanvas(2200, 2000).toDataURL("image/png"), descriptor),
    { message: "The face photo is too large." });
  await assert.rejects(verifyFace(blankPhoto, descriptor),
    { message: "No face was detected. Face the camera in a well-lit area and try again." });
  console.log("PASS academic setup, QR rules, face model inference, manual attendance, history and reports");

  const membersUrl = "/api/authorized-members";
  const claimUrl = "/api/auth/claim-authorized";
  const studentEmail = `member-student-${suffix}@example.test`;
  const recoveryEmail = `member-recovery-${suffix}@example.test`;
  const teacherEmail = `member-teacher-${suffix}@example.test`;
  const inactiveEmail = `member-inactive-${suffix}@example.test`;
  const studentBatch = {
    role: "student", classId: classroom._id,
    emails: ` ${studentEmail.toUpperCase()};${recoveryEmail},${studentEmail}\ninvalid\n${invite.email} `,
  };
  await request("GET", `${membersUrl}?role=student`, 401);
  await request("GET", `${membersUrl}?role=student`, 403, "student");
  await request("POST", `${membersUrl}/confirm`, 403, "teacher", studentBatch);
  await request("POST", `${membersUrl}/confirm`, 403, "teacher", { role: "teacher", emails: teacherEmail });
  await request("POST", `${membersUrl}/confirm`, 400, "manager", { role: "manager", emails: teacherEmail });
  await request("POST", `${membersUrl}/preview`, 400, "manager", { ...studentBatch, classId: "invalid" });
  await request("POST", `${membersUrl}/preview`, 400, "manager", { ...studentBatch, role: "teacher" });
  const preview = await request("POST", `${membersUrl}/preview`, 200, "manager", studentBatch);
  assert.deepEqual(preview.rows.map((row) => row.status), ["valid", "valid", "duplicate", "invalid", "already_registered"]);
  assert.equal(await AuthorizedMember.countDocuments(), 0);
  const saved = await request("POST", `${membersUrl}/confirm`, 200, "manager", studentBatch);
  assert.equal(saved.counts.saved, 2);
  const repeat = await request("POST", `${membersUrl}/confirm`, 200, "manager", studentBatch);
  assert.equal(repeat.counts.already_authorized, 2);
  const teacherBatch = { role: "teacher", emails: `${teacherEmail};${inactiveEmail},${studentEmail}` };
  const teachersSaved = await request("POST", `${membersUrl}/confirm`, 200, "manager", teacherBatch);
  assert.equal(teachersSaved.counts.saved, 2);
  assert.equal(teachersSaved.counts.conflict, 1);
  assert.equal(await AuthorizedMember.countDocuments({ normalizedEmail: studentEmail }), 1);
  await assert.rejects(AuthorizedMember.create({
    normalizedEmail: studentEmail, role: "teacher", createdBy: identities.manager, updatedBy: identities.manager,
  }), { code: 11000 });
  const addresses = Array.from({ length: 100 }, (_, index) => `bulk-${index}-${suffix}@example.test`);
  const fullBatch = { role: "student", classId: classroom._id, emails: addresses.join("\n") };
  await request("POST", `${membersUrl}/preview`, 400, "manager", { ...fullBatch, emails: `${fullBatch.emails}\nextra@example.test` });
  assert.equal((await request("POST", `${membersUrl}/preview`, 200, "manager", fullBatch)).counts.valid, 100);
  assert.equal((await request("POST", `${membersUrl}/confirm`, 200, "manager", fullBatch)).counts.saved, 100);
  const page = await request("GET", `${membersUrl}?role=student&search=bulk-&page=2`, 200, "manager");
  assert.equal(page.total, 100);
  assert.equal(page.data.length, 20);
  const pending = await request("GET", `${membersUrl}?role=student&search=${encodeURIComponent(studentEmail)}`, 200, "manager");
  assert.equal(pending.data[0].classId._id, classroom._id);
  const { data: newClass } = await request("POST", "/api/class/create", 201, "manager", {
    course: program._id, semester: semester._id, name: "Membership classroom", section: "B",
    latitude: 23.25, longitude: 77.4, radius: 100,
  });
  await request("PATCH", `${membersUrl}/${pending.data[0]._id}`, 200, "manager", { classId: newClass._id });
  const originalCreateAuthorization = AuthorizedMember.create;
  const failedAddress = `fail-${suffix}@example.test`;
  AuthorizedMember.create = function (data) {
    if (data.normalizedEmail === failedAddress) throw new Error("Simulated authorization insert failure");
    return originalCreateAuthorization.call(this, data);
  };
  try {
    const result = await request("POST", `${membersUrl}/confirm`, 200, "manager", {
      role: "teacher", emails: `${failedAddress}\nsuccess-${suffix}@example.test`,
    });
    assert.deepEqual(result.rows.map(({ status }) => status), ["failed", "saved"]);
  } finally {
    AuthorizedMember.create = originalCreateAuthorization;
  }
  console.log("PASS Manager-only bulk preview, validation, duplicates, conflicts, partial failures, pagination, and class edits");

  verificationWorker = startEmailWorker();
  await verificationWorker.waitUntilReady();
  function latestVerificationToken(email) {
    const message = verificationMessages.findLast((entry) => entry.to[0].email === email);
    const link = new URL(message.textContent.trim().split(/\s+/).at(-1));
    return decodeURIComponent(link.pathname.split("/").at(-1));
  }
  async function registerForClaim(email, legacy = true) {
    const sent = once(verificationWorker, "completed", { signal: AbortSignal.timeout(15000) });
    sent.catch(() => {});
    const response = await request("POST", "/api/auth/register", 201, undefined, {
      firstName: "Claim", lastName: "Verification", email, phoneNumber: email, password, faceDescriptor: descriptor,
    });
    assert.equal(response.claimAvailable, undefined);
    assert.equal(response.data.user.role, null);
    assert.equal(response.data.user.isVerified, false);
    await sent;
    if (legacy) {
      // Model registrations created before automatic verification-based grants were introduced.
      await User.updateOne({ _id: response.data.user._id }, { $unset: { signupPasswordRequired: "" } });
    }
    return { id: response.data.user._id, token: latestVerificationToken(email) };
  }

  const autoTeacher = `auto-teacher-${suffix}@example.test`;
  const revokedTeacher = `revoked-teacher-${suffix}@example.test`;
  await request("POST", `${membersUrl}/confirm`, 200, "manager", { role: "teacher", emails: `${autoTeacher}\n${revokedTeacher}` });
  for (const [email, expected] of [[addresses[0], "student"], [autoTeacher, "teacher"], [revokedTeacher, undefined]]) {
    const account = await registerForClaim(email, false);
    const authorization = await AuthorizedMember.findOne({ normalizedEmail: email });
    if (!expected) {
      await request("DELETE", `${membersUrl}/${authorization._id}`, 204, "manager");
      await request("PATCH", `${membersUrl}/${authorization._id}`, 409, "manager", { state: "active" });
    }
    await request("POST", "/api/auth/verify", 428, undefined, { token: account.token });
    assert.equal((await User.findById(account.id)).roleId, undefined);
    assert.equal((await User.findById(account.id)).isVerified, false);
    const verify = () => request("POST", "/api/auth/verify", 200, undefined, { token: account.token, password, role: "manager" });
    for (const result of await Promise.all([verify(), verify()])) {
      assert.equal(result.role, expected);
      assert.equal(Boolean(result.pendingAccess), !expected);
    }
    const claimed = await AuthorizedMember.findById(authorization._id);
    assert.equal(String(claimed.claimedUserId), expected ? account.id : "undefined");
    if (expected === "student") {
      assert.equal(await enrollmentModel.countDocuments({ student: account.id, class: classroom._id, course: null }), 1);
      const filtered = await request("GET", `/api/people?role=student&classId=${classroom._id}&semesterId=${semester._id}&search=${email}`, 200, "manager");
      assert.equal(filtered.data[0]._id, account.id);
      assert.equal(filtered.data[0].classes[0].semesterName, semester.name);
    }
  }
  console.log("PASS automatic verified Student and Teacher grants, revocation, safe retries, and filtered People directory");

  const studentClaim = await registerForClaim(studentEmail);
  const freshPassword = randomBytes(21).toString("base64url");
  await request("POST", claimUrl, 409, undefined, { token: studentClaim.token, newPassword: freshPassword });
  assert.equal((await request("POST", "/api/auth/verify", 200, undefined, { token: studentClaim.token })).claimAvailable, true);
  const beforeClaim = await request("POST", "/api/auth/login", 200, "studentClaim", { email: studentEmail, password });
  assert.equal(beforeClaim.data.user.role, null);
  await request("GET", "/api/course/mycourses", 403, "studentClaim");
  await request("POST", claimUrl, 400, undefined, { token: studentClaim.token, newPassword: password });
  assert.equal(await enrollmentModel.countDocuments({ student: studentClaim.id }), 0);

  const contenders = [freshPassword, randomBytes(21).toString("base64url")];
  const races = await Promise.all(contenders.map((newPassword) => fetch(base + claimUrl, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: studentClaim.token, newPassword }),
  })));
  assert.deepEqual(races.map((response) => response.status).sort(), [200, 409]);
  const winner = contenders[races.findIndex((response) => response.status === 200)];
  await request("POST", claimUrl, 200, undefined, { token: studentClaim.token, newPassword: winner });
  await request("POST", claimUrl, 409, undefined, { token: studentClaim.token, newPassword: randomBytes(21).toString("base64url") });
  await request("GET", "/api/auth/me", 401, "studentClaim");
  await request("POST", "/api/auth/refresh", 401, "studentClaim");
  await request("POST", "/api/auth/login", 401, undefined, { email: studentEmail, password });
  assert.equal((await request("POST", "/api/auth/login", 200, "studentClaim", { email: studentEmail, password: winner })).data.user.role.name, "student");
  const assigned = await enrollmentModel.find({ student: studentClaim.id }).lean();
  assert.equal(assigned.length, 1);
  assert.equal(String(assigned[0].class), newClass._id);
  assert.equal(assigned[0].course, null);
  assert.equal(assigned[0].status, "active");
  assert.equal(String((await AuthorizedMember.findOne({ normalizedEmail: studentEmail })).claimedUserId), studentClaim.id);
  await request("PATCH", `${membersUrl}/${pending.data[0]._id}`, 409, "manager", { state: "inactive" });
  assert.deepEqual((await User.findById(studentClaim.id).lean()).faceDescriptor, descriptor);
  console.log("PASS Student claim requires fresh credentials, revokes old sessions, and enrolls exactly once under concurrency");

  const recovery = await registerForClaim(recoveryEmail);
  await request("POST", "/api/auth/verify", 200, undefined, { token: recovery.token });
  const oldEnrollment = await enrollmentModel.create({ student: recovery.id, class: classroom._id, status: "dropped" });
  await request("POST", claimUrl, 409, undefined, { token: recovery.token, newPassword: freshPassword });
  assert.equal((await User.findById(recovery.id)).roleId, undefined);
  await request("PUT", `/api/enrollment/${oldEnrollment._id}`, 200, "manager", { status: "active" });
  const reserveEnrollment = enrollmentModel.updateOne;
  const reserving = Promise.withResolvers();
  const continueReservation = Promise.withResolvers();
  enrollmentModel.updateOne = function (filter, changes, ...options) {
    if (!changes.$set?.membershipAuthorizationId) return reserveEnrollment.call(this, filter, changes, ...options);
    reserving.resolve();
    return continueReservation.promise.then(() => reserveEnrollment.call(this, filter, changes, ...options));
  };
  const interruptedClaim = request("POST", claimUrl, 409, undefined, { token: recovery.token, newPassword: freshPassword });
  try {
    await Promise.race([reserving.promise, interruptedClaim.then(() => assert.fail("Claim did not reach the enrollment barrier"))]);
    await request("DELETE", `/api/enrollment/${oldEnrollment._id}`, 200, "manager");
  } finally {
    continueReservation.resolve();
    enrollmentModel.updateOne = reserveEnrollment;
    await interruptedClaim;
  }
  assert.equal((await User.findById(recovery.id)).roleId, undefined);
  await request("POST", claimUrl, 200, undefined, { token: recovery.token, newPassword: freshPassword });
  assert.equal(await enrollmentModel.countDocuments({ student: recovery.id }), 1);

  const instructor = await registerForClaim(teacherEmail);
  await request("POST", "/api/auth/verify", 200, undefined, { token: instructor.token });
  assert.equal((await User.findById(instructor.id)).roleId, undefined);
  const updateMember = AuthorizedMember.updateOne;
  try {
    AuthorizedMember.updateOne = function (filter, changes, ...options) {
      if (changes.$set?.claimedUserId) throw new Error("Simulated claim completion write failure");
      return updateMember.call(this, filter, changes, ...options);
    };
    await request("POST", claimUrl, 500, undefined, { token: instructor.token, newPassword: freshPassword });
  } finally {
    AuthorizedMember.updateOne = updateMember;
  }
  const applied = await User.findById(instructor.id).select("+password");
  assert.equal(applied.credentialVersion, 1);
  await request("PUT", `/api/auth/${instructor.id}/role`, 409, "manager", { roleId: "student" });
  await request("POST", claimUrl, 200, undefined, { token: instructor.token, newPassword: freshPassword });
  const retried = await User.findById(instructor.id).select("+password");
  assert.equal(retried.password, applied.password);
  assert.equal(retried.credentialVersion, 1);
  assert.equal((await request("POST", "/api/auth/login", 200, "teacherClaim", {
    email: teacherEmail, password: freshPassword,
  })).data.user.role.name, "teacher");
  assert.equal((await request("GET", "/api/course/teacher", 200, "teacherClaim")).data.length, 0);
  assert.equal(await enrollmentModel.countDocuments({ student: instructor.id }), 0);

  const inactive = await registerForClaim(inactiveEmail);
  await request("POST", "/api/auth/verify", 200, undefined, { token: inactive.token });
  const inactiveMember = await AuthorizedMember.findOne({ normalizedEmail: inactiveEmail });
  await request("PATCH", `${membersUrl}/${inactiveMember._id}`, 200, "manager", { state: "inactive" });
  await request("POST", claimUrl, 409, undefined, { token: inactive.token, newPassword: freshPassword });
  assert.equal((await User.findById(inactive.id)).roleId, undefined);
  await request("PATCH", `${membersUrl}/${inactiveMember._id}`, 200, "manager", { state: "active" });
  await request("POST", claimUrl, 200, undefined, { token: inactive.token, newPassword: freshPassword });

  const existingAccount = await User.findOne({ email: invite.email }).select("+password").lean();
  await AuthorizedMember.create({
    role: "teacher", normalizedEmail: invite.email, createdBy: identities.manager, updatedBy: identities.manager,
  });
  const existingToken = emailVerificationToken(existingAccount);
  assert.equal((await request("POST", "/api/auth/verify", 200, undefined, { token: existingToken })).claimAvailable, undefined);
  await request("POST", claimUrl, 409, undefined, { token: existingToken, newPassword: freshPassword });
  const unchanged = await User.findById(existingAccount._id).select("+password").lean();
  assert.equal(unchanged.password, existingAccount.password);
  assert.equal(String(unchanged.roleId), String(existingAccount.roleId));
  assert.deepEqual(unchanged.faceDescriptor, existingAccount.faceDescriptor);
  console.log("PASS Teacher claims, deactivation/reactivation, inactive enrollment recovery, and existing-account protections");

  const existingBatch = { role: "student", classId: classroom._id, emails: additionalTeacher.email };
  const existingReview = await request("POST", `${membersUrl}/preview`, 200, "manager", existingBatch);
  assert.equal(existingReview.rows[0].account.id, String(additionalTeacher._id));
  assert.equal(existingReview.rows[0].account.role, "teacher");
  assert.equal((await request("POST", `${membersUrl}/confirm`, 200, "manager", existingBatch)).counts.saved, 0);
  const staleEmail = `stale-review-${suffix}@example.test`;
  assert.equal((await request("POST", `${membersUrl}/confirm`, 200, "manager", {
    ...existingBatch, emails: staleEmail, approvedAccounts: [{ email: staleEmail, userId: String(additionalTeacher._id) }],
  })).counts.conflict, 1);
  assert.equal(await AuthorizedMember.exists({ normalizedEmail: staleEmail }), null);
  const original = await User.findById(additionalTeacher._id).select("+password").lean();
  assert.equal((await request("POST", `${membersUrl}/confirm`, 200, "manager", {
    ...existingBatch, approvedAccounts: [{ email: original.email, userId: String(additionalTeacher._id) }],
  })).counts.saved, 1);
  assert.deepEqual(await User.findById(original._id).select("+password").lean(), original);
  assert.equal(await enrollmentModel.countDocuments({ student: original._id }), 0);
  const approval = await AuthorizedMember.findOne({ normalizedEmail: original.email });
  assert.equal(String(approval.approvedUserId), String(original._id));
  assert.equal((await request("POST", "/api/auth/verify", 200, undefined, {
    token: emailVerificationToken(original),
  })).claimAvailable, undefined);

  async function resendClaimLink(user) {
    const sent = once(verificationWorker, "completed", { signal: AbortSignal.timeout(15000) });
    sent.catch(() => {});
    await request("POST", "/api/auth/resend-verification", 200, undefined, { email: user.email, password });
    await sent;
    return latestVerificationToken(user.email);
  }
  const approvedToken = await resendClaimLink(original);
  assert.deepEqual(await request("POST", "/api/auth/verify", 200, undefined, { token: approvedToken }), {
    success: true, claimAvailable: true, requiresCurrentPassword: true,
  });
  const existingClaim = { token: approvedToken, newPassword: freshPassword, currentPassword: password };
  await request("POST", claimUrl, 401, undefined, { ...existingClaim, currentPassword: undefined });
  assert.equal((await User.findById(original._id).select("+password")).password, original.password);

  const updateUser = User.updateOne;
  const paused = Promise.withResolvers();
  const proceed = Promise.withResolvers();
  User.updateOne = function (filter, changes, ...options) {
    if (!changes.$set?.["membershipClaim.appliedAt"]) return updateUser.call(this, filter, changes, ...options);
    paused.resolve();
    return proceed.promise.then(() => updateUser.call(this, filter, changes, ...options));
  };
  const claiming = request("POST", claimUrl, 200, undefined, existingClaim);
  try {
    await Promise.race([paused.promise, claiming.then(() => assert.fail("Claim did not reach the role write barrier"))]);
    const reserved = await AuthorizedMember.findById(approval._id);
    assert.equal(String(reserved.claimingUserId), String(original._id));
    assert.equal(reserved.claimedUserId, undefined);
    const enrollment = await enrollmentModel.findOne({ student: original._id, class: classroom._id });
    assert.equal(enrollment.status, "active");
    await request("PUT", `/api/auth/${original._id}/role`, 409, "manager", { roleId: "manager" });
    await request("DELETE", `/api/enrollment/${enrollment._id}`, 409, "manager");
    await request("PUT", `/api/enrollment/${enrollment._id}`, 409, "manager", { status: "dropped" });
    assert.equal(String((await User.findById(original._id)).roleId), String(original.roleId));
  } finally {
    proceed.resolve();
    User.updateOne = updateUser;
    await claiming;
  }
  assert.equal(String((await AuthorizedMember.findById(approval._id)).claimedUserId), String(original._id));
  const approvedEnrollment = await enrollmentModel.findOne({ student: original._id, class: classroom._id });
  assert.equal(approvedEnrollment.status, "active");
  assert.equal(await enrollmentModel.countDocuments({ student: original._id, class: classroom._id }), 1);
  await request("GET", "/api/auth/me", 401, "other");
  assert.equal((await request("POST", "/api/auth/login", 200, "approvedClaim", {
    email: original.email, password: freshPassword,
  })).data.user.role.name, "student");
  await request("PUT", `/api/enrollment/${approvedEnrollment._id}`, 200, "manager", { status: "dropped" });
  await request("DELETE", `/api/enrollment/${approvedEnrollment._id}`, 200, "manager");
  console.log("PASS Existing-account approval, mailbox and password proof, and Manager role and enrollment race guards");

  const faceEmail = `legacy-face-${suffix}@example.test`;
  await request("POST", `${membersUrl}/confirm`, 200, "manager", { ...existingBatch, emails: faceEmail });
  const inactiveFaceGrant = await AuthorizedMember.findOne({ normalizedEmail: faceEmail });
  await request("PATCH", `${membersUrl}/${inactiveFaceGrant._id}`, 200, "manager", { state: "inactive" });
  const faceAccount = await User.create({
    firstName: "Legacy", lastName: "Face", email: faceEmail,
    phoneNumber: `test:legacy-face:${suffix}`, password, isVerified: true, faceDescriptor: descriptor,
  });
  assert.equal((await request("POST", `${membersUrl}/confirm`, 200, "manager", {
    ...existingBatch, emails: faceEmail, approvedAccounts: [{ email: faceEmail, userId: String(faceAccount._id) }],
  })).counts.saved, 1);
  const reviewedFaceGrant = await AuthorizedMember.findById(inactiveFaceGrant._id);
  assert.equal(reviewedFaceGrant.state, "inactive");
  assert.equal(String(reviewedFaceGrant.approvedUserId), String(faceAccount._id));
  await request("PATCH", `${membersUrl}/${inactiveFaceGrant._id}`, 200, "manager", { state: "active" });
  const faceToken = await resendClaimLink(faceAccount);
  const faceVerification = await request("POST", "/api/auth/verify", 200, undefined, { token: faceToken });
  assert.match(faceVerification.claimBlocked, /ownership of the existing face enrollment/);
  assert.equal(faceVerification.claimAvailable, undefined);
  await request("POST", claimUrl, 409, undefined, { ...existingClaim, token: faceToken });
  const faceUnchanged = await User.findById(faceAccount._id).select("+password").lean();
  assert.equal(faceUnchanged.roleId, undefined);
  assert.equal(faceUnchanged.password, faceAccount.password);
  assert.deepEqual(faceUnchanged.faceDescriptor, descriptor);
  assert.equal(await enrollmentModel.countDocuments({ student: faceAccount._id }), 0);
  console.log("PASS Existing face descriptor blocks a reviewed claim without changing account data");

  const abandonedEmail = `member-abandoned-${suffix}@example.test`;
  await request("POST", `${membersUrl}/confirm`, 200, "manager", { role: "teacher", emails: abandonedEmail });
  const abandoned = await registerForClaim(abandonedEmail);
  await request("POST", "/api/auth/verify", 200, undefined, { token: abandoned.token });
  try {
    User.updateOne = function (filter, changes, ...options) {
      if (changes.$set?.["membershipClaim.appliedAt"]) throw new Error("Simulated failure before membership role write");
      return updateUser.call(this, filter, changes, ...options);
    };
    await request("POST", claimUrl, 500, undefined, { token: abandoned.token, newPassword: freshPassword });
  } finally {
    User.updateOne = updateUser;
  }
  const abandonedGrant = await AuthorizedMember.findOne({ normalizedEmail: abandonedEmail });
  assert.equal(String(abandonedGrant.claimingUserId), abandoned.id);
  assert.equal(abandonedGrant.claimedUserId, undefined);
  await User.deleteOne({ _id: abandoned.id });
  const replacement = await registerForClaim(abandonedEmail);
  assert.notEqual(replacement.id, abandoned.id);
  assert.equal((await request("POST", "/api/auth/verify", 200, undefined, { token: replacement.token })).claimAvailable, undefined);
  await request("POST", claimUrl, 409, undefined, { token: replacement.token, newPassword: freshPassword });
  const stillReserved = await AuthorizedMember.findById(abandonedGrant._id);
  assert.equal(String(stillReserved.claimingUserId), abandoned.id);
  assert.equal(stillReserved.claimedUserId, undefined);
  assert.equal((await User.findById(replacement.id)).roleId, undefined);
  console.log("PASS Abandoned reservation cannot transfer to a replacement account");

  await verificationWorker.close();
  verificationWorker = undefined;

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
