import mongoose from "mongoose";
import bcrypt from "bcrypt";
import AuthorizedMember from "../models/authorizedMember.model.js";
import User from "../models/user.model.js";
import Role from "../models/role.model.js";
import { academicCourseModel } from "../models/academicCourse.model.js";
import { semesterModel } from "../models/semester.model.js";
import { classModel } from "../models/class.model.js";
import { AppError } from "../utils/errors.js";
import EnrollmentService from "./enrollment.service.js";
import { readEmailVerificationToken } from "./sessionAuth.service.js";

export const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validPassword = (value) => typeof value === "string" && value.length >= 8 && Buffer.byteLength(value) <= 72;

const roles = ["student", "teacher"];
const maxBatchSize = 100;
const statuses = ["valid", "invalid", "duplicate", "already_authorized", "already_registered", "conflict", "saved", "failed"];
const enrollments = new EnrollmentService();
const unavailable = () => new AppError("This membership claim is unavailable. Contact your manager.", 409);
const validId = (value) => typeof value === "string" && mongoose.isObjectIdOrHexString(value);
const sameId = (a, b) => String(a ?? "") === String(b ?? "");
const existingRoleAllowed = (role) => !role || ["user", "teacher"].includes(role.name);
const faceBlocked = "Membership cannot be claimed until ownership of the existing face enrollment can be verified.";

export function validAuthorizationEmail(email) {
  if (email.length > 254 || !emailPattern.test(email)) return false;
  const [local, domain] = email.split("@");
  return local.length <= 64 && !local.startsWith(".") && !local.endsWith(".") && !local.includes("..") &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) &&
    domain.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

export async function validateClass(id, session = null) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new AppError("Select an existing class section.", 400);
  const classroom = await classModel.findById(id).select("course semester").session(session);
  const course = classroom?.course && await academicCourseModel.exists({ _id: classroom.course }).session(session);
  const semester = classroom?.semester && await semesterModel.exists({
    _id: classroom.semester, course: classroom.course,
  }).session(session);
  if (!course || !semester) throw new AppError("Select a class linked to its academic course and semester.", 400);
  return classroom._id;
}

async function classifyBatch({ role, classId, emails } = {}) {
  if (!roles.includes(role) || (role === "teacher" && classId != null)) {
    throw new AppError("Choose a Student class section or the Teacher list.", 400);
  }
  if (typeof emails !== "string" || emails.length > 30_000) throw new AppError("Paste up to 100 email addresses.", 400);
  const addresses = emails.split(/[\r\n,;]+/).map(normalizeEmail).filter(Boolean);
  if (!addresses.length || addresses.length > maxBatchSize) throw new AppError("Paste between 1 and 100 email addresses.", 400);
  const selectedClass = role === "student" ? await validateClass(classId) : undefined;
  const candidates = [...new Set(addresses.filter(validAuthorizationEmail))];
  const [members, users] = await Promise.all([
    AuthorizedMember.find({ normalizedEmail: { $in: candidates } })
      .select("normalizedEmail role classId revokedAt approvedUserId claimingUserId claimStartedAt claimedUserId").lean(),
    User.find({ email: { $in: candidates } }).collation({ locale: "en", strength: 2 })
      .select("email roleId secondaryRoleId isSample faceDescriptor +membershipClaim").populate("roleId", "name").lean(),
  ]);
  const existing = new Map(members.map((item) => [item.normalizedEmail, item]));
  const registered = new Map(users.map((user) => [normalizeEmail(user.email), user]));
  const seen = new Set();
  const rows = addresses.map((email) => {
    if (!validAuthorizationEmail(email)) return { email, status: "invalid" };
    if (seen.has(email)) return { email, status: "duplicate" };
    seen.add(email);
    const previous = existing.get(email);
    const alreadyRegistered = registered.has(email);
    if (previous && (previous.role !== role || !sameId(previous.classId, selectedClass))) {
      return { email, status: "conflict", alreadyRegistered };
    }
    if (alreadyRegistered) {
      const user = registered.get(email);
      const roleId = user.roleId;
      const available = !previous || (!previous.revokedAt && !previous.approvedUserId && !previous.claimStartedAt && !previous.claimingUserId &&
        !previous.claimedUserId && !sameId(user.membershipClaim?.authorizationId, previous._id));
      const account = available && !user.isSample && !user.secondaryRoleId && existingRoleAllowed(roleId)
        ? {
          id: user._id, role: roleId?.name ?? null, roleId: roleId?._id ?? null,
          faceBlocked: Boolean(user.faceDescriptor?.length), existingAuthorizationId: previous?._id,
        }
        : undefined;
      return { email, status: "already_registered", ...(account && { account }) };
    }
    return { email, status: previous ? "already_authorized" : "valid" };
  });
  return { role, classId: selectedClass, rows };
}

function batchResult(rows) {
  const counts = Object.fromEntries(statuses.map((status) => [status, 0]));
  for (const row of rows) counts[row.status]++;
  return { rows, counts };
}

export async function previewAuthorizations(body) {
  return batchResult((await classifyBatch(body ?? {})).rows);
}

export async function confirmAuthorizations(body, managerId) {
  const { role, classId, rows } = await classifyBatch(body ?? {});
  const approvals = body?.approvedAccounts ?? [];
  const newEmails = body?.newEmails;
  if (!Array.isArray(approvals) || approvals.length > maxBatchSize || !approvals.every((account) =>
    account && validId(account.userId) && validAuthorizationEmail(normalizeEmail(account.email))) ||
    (newEmails !== undefined && (!Array.isArray(newEmails) || newEmails.length > maxBatchSize ||
      !newEmails.every((email) => validAuthorizationEmail(normalizeEmail(email)))))) {
    throw new AppError("Choose the existing accounts you reviewed.", 400);
  }
  const approved = new Map(approvals.map(({ email, userId }) => [normalizeEmail(email), userId]));
  const reviewedNew = newEmails && new Set(newEmails.map(normalizeEmail));
  await AuthorizedMember.init();
  const eligible = rows.filter((row) => {
    const reviewedId = approved.get(row.email);
    if (!reviewedId) {
      if (row.status !== "valid") return false;
      if (!reviewedNew || reviewedNew.has(row.email)) return true;
      row.status = "conflict";
      return false;
    }
    if (row.status === "duplicate") return false;
    if (row.account && sameId(row.account.id, reviewedId)) return true;
    row.status = "conflict";
    return false;
  });
  for (let offset = 0; offset < eligible.length; offset += 25) {
    await Promise.all(eligible.slice(offset, offset + 25).map(async (row) => {
      try {
        const account = row.account;
        const approval = account && { approvedUserId: account.id, approvedRoleId: account.roleId };
        if (account?.existingAuthorizationId) {
          const updated = await AuthorizedMember.updateOne({
            _id: account.existingAuthorizationId, normalizedEmail: row.email, role, classId: classId ?? null, revokedAt: null,
            approvedUserId: null, claimingUserId: null, claimStartedAt: null, claimedUserId: null,
          }, { $set: { ...approval, updatedBy: managerId } });
          row.status = updated.matchedCount ? "saved" : "conflict";
        } else {
          await AuthorizedMember.create({
            normalizedEmail: row.email, role, classId, createdBy: managerId, updatedBy: managerId, ...approval,
          });
          row.status = "saved";
        }
      } catch (error) {
        row.status = error.code === 11000 ? "already_authorized" : "failed";
      }
    }));
  }
  return batchResult(rows);
}

export async function listAuthorizations({ role, search = "", page = "1" }) {
  if (!roles.includes(role) || typeof search !== "string" || search.length > 254 ||
      typeof page !== "string" || !/^\d{1,6}$/.test(page)) {
    throw new AppError("Choose a valid list and search.", 400);
  }
  const currentPage = Math.max(1, Number(page));
  const limit = 20;
  const escaped = normalizeEmail(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const filter = { role, ...(escaped && { normalizedEmail: { $regex: `^${escaped}` } }) };
  const [data, total] = await Promise.all([
    AuthorizedMember.find(filter).sort({ normalizedEmail: 1 }).skip((currentPage - 1) * limit).limit(limit)
      .select("normalizedEmail role classId state claimedAt claimStartedAt approvedUserId revokedAt")
      .populate("classId", "name section course semester").lean(),
    AuthorizedMember.countDocuments(filter),
  ]);
  return { data, total, page: currentPage, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function updateAuthorization(id, body, managerId, { revoke = false } = {}) {
  if (!validId(id)) throw new AppError("Invalid authorization ID.", 400);
  const { state, classId } = body ?? {};
  const changeState = state !== undefined;
  if (changeState ? !["active", "inactive"].includes(state) || classId !== undefined : !validId(classId)) {
    throw new AppError("Choose a new state or class section.", 400);
  }
  const member = await AuthorizedMember.findById(id);
  if (!member) throw new AppError("Authorization not found.", 404);
  if (member.revokedAt) {
    if (revoke) return member;
    throw new AppError("This authorization was removed.", 409);
  }
  if ((member.claimStartedAt || member.claimedUserId) && !(revoke && member.claimedUserId)) {
    throw new AppError("This authorization is already being claimed or has been claimed.", 409);
  }
  if (!changeState && member.role !== "student") throw new AppError("Only Student authorizations have a class section.", 400);
  const fields = changeState ? { state, ...(revoke && { revokedAt: new Date() }) } : { classId: await validateClass(classId) };
  if (state === "active" && member.role === "student") await validateClass(member.classId);
  const updated = await AuthorizedMember.findOneAndUpdate(
    {
      _id: id, updatedAt: member.updatedAt, revokedAt: null,
      ...(revoke && member.claimedUserId
        ? { claimedUserId: member.claimedUserId }
        : { claimStartedAt: null, claimedUserId: null }),
    },
    { $set: { ...fields, updatedBy: managerId } },
    { returnDocument: "after", runValidators: true },
  ).select("normalizedEmail role classId state");
  if (!updated) throw new AppError("The authorization changed. Reload the list and retry.", 409);
  return updated;
}

export function findSignupAuthorization(email) {
  return AuthorizedMember.findOne({
    normalizedEmail: email, state: "active", revokedAt: null, approvedUserId: null, claimingUserId: null,
    claimStartedAt: null, claimedUserId: null,
  }).select("_id");
}

function claimTarget(user, authorizationId) {
  return {
    normalizedEmail: normalizeEmail(user.email), state: "active", revokedAt: null,
    $or: [
      { approvedUserId: user._id, ...(authorizationId && { _id: authorizationId }) },
      { approvedUserId: null, _id: user.membershipClaim?.authorizationId ?? null },
    ],
    claimingUserId: { $in: [null, user._id] },
  };
}

export async function findClaimAuthorization(userId, email) {
  const user = await User.findOne({ _id: userId, email, isSample: { $ne: true } }).select("email roleId +membershipClaim");
  if (!user) return null;
  const member = await AuthorizedMember.findOne({ ...claimTarget(user), claimedUserId: null });
  if (!member || (!user.membershipClaim?.appliedAt && !sameId(user.roleId, member.approvedRoleId))) return null;
  return member;
}

export async function claimAvailability(userId, email, authorizationId) {
  const member = await findClaimAuthorization(userId, email);
  if (!member) return {};
  if (!member.approvedUserId) return { claimAvailable: true };
  if (!sameId(member._id, authorizationId)) return {};
  const user = await User.findById(userId).select("faceDescriptor");
  if (user?.faceDescriptor?.length) return { claimBlocked: faceBlocked };
  return { claimAvailable: true, requiresCurrentPassword: true };
}

export async function claimMembership(token, newPassword, currentPassword) {
  const { id, email, authorizationId } = readEmailVerificationToken(token);
  if (!validPassword(newPassword)) throw new AppError("Use a new password of at least eight characters and at most 72 bytes.", 400);
  const accountFilter = { _id: id, email, isVerified: true, isSample: { $ne: true }, secondaryRoleId: null };
  const readAccount = () => User.findOne(accountFilter).select("+password +membershipClaim");
  let user = await readAccount();
  if (!user) throw unavailable();
  let member = await AuthorizedMember.findOne({
    ...claimTarget(user, authorizationId), claimedUserId: { $in: [null, user._id] },
  });
  if (!member || (member.approvedUserId && !sameId(authorizationId, member._id))) throw unavailable();
  const applied = () => user?.membershipClaim?.appliedAt && sameId(user.membershipClaim.authorizationId, member._id);
  const approved = Boolean(member.approvedUserId);
  const filter = { _id: member._id, normalizedEmail: normalizeEmail(email), state: "active", approvedUserId: member.approvedUserId ?? null };
  const role = await Role.findOne({ name: member.role }).select("_id");
  if (!role) throw new AppError("Membership role is unavailable. Contact your manager.", 503);

  if (!applied()) {
    if (approved && user.faceDescriptor?.length) throw new AppError(faceBlocked, 409);
    if (!sameId(user.roleId, member.approvedRoleId)) throw new AppError("The account role changed. Ask your manager to review the authorization.", 409);
    if (approved && (typeof currentPassword !== "string" || Buffer.byteLength(currentPassword) > 72 ||
        !(await user.comparePassword(currentPassword)))) {
      throw new AppError("Enter your current account password to claim membership.", 401);
    }
    if (await user.comparePassword(newPassword)) throw new AppError("Choose a password different from your current password.", 400);
    if (member.role === "student") await validateClass(member.classId);

    const previousHash = user.password;
    const startedAt = user.membershipClaim?.startedAt;
    // A legacy timestamp-only reservation can be resumed only by the account already marked with it.
    if (member.claimStartedAt && !member.claimingUserId &&
        (!sameId(user.membershipClaim?.authorizationId, member._id) || +startedAt !== +member.claimStartedAt)) {
      throw unavailable();
    }
    const pendingAccount = {
      ...accountFilter, roleId: member.approvedRoleId ?? null, password: previousHash,
      ...(approved && { "faceDescriptor.0": { $exists: false } }),
    };
    // The role editor and claim both compare and write the account before any grant reservation.
    await User.updateOne({
      ...pendingAccount, "membershipClaim.startedAt": null,
      "membershipClaim.authorizationId": approved ? { $in: [null, member._id] } : member._id,
    }, {
      $set: { membershipClaim: { authorizationId: member._id, startedAt: new Date() } },
    });
    user = await readAccount();
    if (!applied()) {
      if (!user?.membershipClaim?.startedAt || !sameId(user.membershipClaim.authorizationId, member._id) ||
          !sameId(user.roleId, member.approvedRoleId) || user.password !== previousHash) {
        throw new AppError("The account changed. Reload the verification link and retry.", 409);
      }
      const target = { ...filter, classId: member.classId ?? null, approvedRoleId: member.approvedRoleId ?? null };
      await AuthorizedMember.updateOne({
        ...target, claimedUserId: null, claimingUserId: null, claimStartedAt: member.claimStartedAt ?? null,
      }, { $set: { claimingUserId: id, claimStartedAt: user.membershipClaim.startedAt } });
      member = await AuthorizedMember.findOne({ ...target, claimingUserId: id });
      if (!member) throw new AppError("The authorization changed. Reopen the link and retry.", 409);

      const password = await bcrypt.hash(newPassword, 10);
      if (member.role === "student") {
        await validateClass(member.classId);
        await enrollments.prepareMembershipEnrollment(
          { student: id, class: member.classId, course: null, status: "active", enrolledBy: member.updatedBy },
          member._id,
        );
      }
      await User.updateOne({
        ...pendingAccount,
        "membershipClaim.authorizationId": member._id, "membershipClaim.startedAt": user.membershipClaim.startedAt,
        "membershipClaim.appliedAt": null,
      }, {
        $set: { password, roleId: role._id, "membershipClaim.appliedAt": new Date() },
        $inc: { credentialVersion: 1 },
      });
      user = await readAccount();
    }
  }

  // The user marker is written atomically with the role and password. A retry can finish this write
  // without granting the role twice or changing a password after a concurrent successful claim.
  if (!applied()) throw unavailable();
  if (!member.claimingUserId && +member.claimStartedAt === +user.membershipClaim.startedAt) {
    // Upgrade legacy reservations finalized by this account, or recover its incomplete final write.
    await AuthorizedMember.updateOne({
      ...filter, claimStartedAt: member.claimStartedAt, claimingUserId: null, claimedUserId: { $in: [null, id] },
    }, { $set: { claimingUserId: id } });
  }
  if (!(await AuthorizedMember.exists({ ...filter, claimingUserId: id, claimedUserId: { $in: [null, id] } }))) throw unavailable();
  await AuthorizedMember.updateOne({ ...filter, claimingUserId: id, claimedUserId: null }, {
    $set: { claimedUserId: user._id, claimedAt: user.membershipClaim.appliedAt },
  });
  if (!(await user.comparePassword(newPassword))) {
    throw new AppError("Membership has already been claimed. Sign in with the current password.", 409);
  }
}
