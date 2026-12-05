import mongoose from "mongoose";
import Role from "../models/role.model.js";
import User from "../models/user.model.js";
import AuthorizedMember from "../models/authorizedMember.model.js";
import { classModel } from "../models/class.model.js";
import { semesterModel } from "../models/semester.model.js";
import { enrollmentModel } from "../models/enrollment.model.js";
import { AppError } from "../utils/errors.js";
import { paginateAggregation } from "../utils/pagination.js";
import { publicAccount, roleNames } from "./sessionAuth.service.js";
import { normalizeEmail, validAuthorizationEmail } from "./authorizedMember.service.js";

const assignable = ["manager", "teacher", "student"];
const validId = (value) => typeof value === "string" && mongoose.isObjectIdOrHexString(value);
const conflict = () => new AppError("The account changed or a membership claim is in progress. Reload and retry.", 409);
const forbidden = () => new AppError("You do not have permission to change this role.", 403);

export async function listPeople({ role: actorRole, userId }, { role = "", search = "", classId = "", semesterId = "", page = "1" }) {
  if (typeof search !== "string" || search.length > 254 || typeof page !== "string" || !/^\d{1,6}$/.test(page) ||
      !["", "manager", "teacher", "student"].includes(role) ||
      (classId !== "" && !validId(classId)) || (semesterId !== "" && !validId(semesterId))) {
    throw new AppError("Choose valid People filters.", 400);
  }
  if (actorRole !== "manager" && role && role !== "student") throw forbidden();
  const searchText = search.trim().replace(/[.*+?^$${}()|[\]\\]/g, "\\$&");
  const roleFilter = actorRole === "teacher" ? "student" : role;

  const pipeline = [
    { $project: { firstName: 1, lastName: 1, email: 1, isVerified: 1, roleId: 1, secondaryRoleId: 1, roleRevokedAt: 1 } },
    ...(searchText ? [{ $match: { $or: [
      { email: { $regex: searchText, $options: "i" } },
      { $expr: { $regexMatch: { input: { $concat: ["$firstName", " ", "$lastName"] }, regex: searchText, options: "i" } } },
    ] } }] : []),
    { $lookup: { from: Role.collection.name, localField: "roleId", foreignField: "_id", as: "role" } },
    { $unwind: { path: "$role", preserveNullAndEmptyArrays: true } },
    { $lookup: { from: Role.collection.name, localField: "secondaryRoleId", foreignField: "_id", as: "secondary" } },
    ...(roleFilter ? [{ $match: roleFilter === "manager" ? { $or: [
      { "role.name": "manager" }, { "role.name": "admin", "secondary.name": "manager" },
    ] } : { "role.name": roleFilter } }] : []),
    { $lookup: {
      from: enrollmentModel.collection.name, localField: "_id", foreignField: "student", as: "enrollments",
      pipeline: [{ $match: { status: "active" } }, { $group: { _id: "$class" } }],
    } },
    { $lookup: {
      from: classModel.collection.name, localField: "enrollments._id", foreignField: "_id", as: "classes",
      pipeline: [
        { $lookup: { from: semesterModel.collection.name, localField: "semester", foreignField: "_id", as: "semesterInfo" } },
        { $project: { name: 1, section: 1, semester: 1, semesterName: { $first: "$semesterInfo.name" } } },
        { $sort: { name: 1, _id: 1 } },
      ],
    } },
    ...(classId || semesterId ? [{ $match: { classes: { $elemMatch: {
      ...(classId && { _id: new mongoose.Types.ObjectId(classId) }),
      ...(semesterId && { semester: new mongoose.Types.ObjectId(semesterId) }),
    } } } }] : []),
    { $sort: { lastName: 1, firstName: 1, _id: 1 } },
  ];
  const { data, pagination } = await paginateAggregation(User, pipeline, { page, limit: 10 });
  return { pagination, data: data.map(({ _id, firstName, lastName, email, isVerified, role: primary, secondary, secondaryRoleId, classes, roleRevokedAt }) => {
    const roles = roleNames({ roleId: primary, secondaryRoleId: secondary[0] });
    return {
      _id, firstName, lastName, email, isVerified: Boolean(isVerified),
      role: primary && { _id: primary._id, name: primary.name },
      roles,
      classes: primary?.name === "student" ? classes : [],
      status: !isVerified ? "pending_verification" : assignable.some(name => roles.includes(name)) || roles.includes("admin") ? "active" : roleRevokedAt ? "revoked" : "pending_access",
      canAssign: actorRole === "manager" && Boolean(isVerified) && String(_id) !== userId && primary?.name !== "admin" && !secondaryRoleId,
    };
  }) };
}

export async function updatePeopleRole({ userId: actorId, role: actorRole }, userId, roleInput) {
  if (!["manager", "teacher"].includes(actorRole)) throw forbidden();
  if (!validId(userId)) throw new AppError("User not found.", 404);
  if (String(new mongoose.Types.ObjectId(userId)) === actorId) throw forbidden();
  if (roleInput !== null && typeof roleInput !== "string") throw new AppError("Choose a role.", 400);
  const nextRole = roleInput === null ? null : await Role.findOne(validId(roleInput)
    ? { _id: roleInput } : { name: roleInput }).select("name");
  if (roleInput !== null && !nextRole) throw new AppError("Choose an assignable role.", 400);
  if (actorRole === "teacher" && nextRole?.name !== "student") throw forbidden();
  if (nextRole && ![...assignable, "user"].includes(nextRole.name)) throw forbidden();

  const loadTarget = (session) => User.findById(userId).session(session).select("roleId secondaryRoleId isVerified isSample roleRevokedAt +membershipClaim")
    .populate({ path: "roleId", select: "name", transform: (role, id) => role ?? id });
  const update = async (previous, session = null) => {
    if (!previous) throw new AppError("User not found.", 404);
    const oldName = previous.roleId?.name;
    if (oldName === "admin" || previous.secondaryRoleId ||
        (actorRole === "teacher" && (previous.roleRevokedAt || (previous.roleId && !["user", "student"].includes(oldName))))) throw forbidden();
    if (nextRole && assignable.includes(nextRole.name) && !previous.isVerified) {
      throw new AppError("The account must verify its email before receiving a role.", 409);
    }
    if (previous.isSample && nextRole?.name === "manager") throw forbidden();
    const claim = previous.membershipClaim;
    let claimGuard = { "membershipClaim.startedAt": null };
    if (claim?.startedAt) {
      if (!claim.appliedAt || !await AuthorizedMember.exists({ _id: claim.authorizationId, claimedUserId: userId }).session(session)) throw conflict();
      claimGuard = { "membershipClaim.authorizationId": claim.authorizationId, "membershipClaim.appliedAt": claim.appliedAt };
    }
    const roleId = previous.roleId?._id ?? previous.roleId ?? null;
    const grantsAccess = nextRole && assignable.includes(nextRole.name);
    const sameRole = String(roleId) === String(nextRole?._id ?? null);
    const set = { ...(nextRole && { roleId: nextRole._id }), ...(!grantsAccess && { roleRevokedAt: new Date() }) };
    const unset = { provisionedRoleId: "", ...(!nextRole && { roleId: "" }), ...(grantsAccess && { roleRevokedAt: "" }) };
    const user = await User.findOneAndUpdate(
      { _id: userId, roleId, secondaryRoleId: null, roleRevokedAt: previous.roleRevokedAt ?? null,
        ...(previous.isVerified && { isVerified: true }), ...claimGuard },
      sameRole ? { $set: { roleId } } : { $set: set, $unset: unset, $inc: { credentialVersion: 1 } },
      { session, returnDocument: "after" },
    ).populate("roleId", "name description");
    if (!user) throw conflict();
    return { user: publicAccount(user), oldName, changed: !sameRole };
  };

  const previous = await loadTarget(null);
  const result = previous?.roleId?.name === "manager" && nextRole?.name !== "manager" && actorRole === "manager" && !previous.secondaryRoleId
    ? await mongoose.connection.transaction(async (session) => {
      // Every Manager demotion writes the same role record before reading the remaining Managers.
      const managerRole = await Role.findOneAndUpdate({ name: "manager" },
        { $inc: { __v: 1 } }, { session, timestamps: false });
      const actor = await User.findById(actorId).session(session).populate("roleId secondaryRoleId", "name");
      if (!actor?.isVerified || !roleNames(actor).includes("manager")) throw forbidden();
      const target = await loadTarget(session);
      if (target?.roleId?.name === "manager" && !await User.exists({
        _id: { $ne: userId }, roleId: managerRole._id, isVerified: true, isSample: { $ne: true },
      }).session(session)) throw new AppError("The last verified primary Manager cannot be removed.", 409);
      return update(target, session);
    }, { writeConcern: { w: "majority" } })
    : await update(previous);
  if (result.changed) {
    console.info("People role changed", { actorId, userId, from: result.oldName ?? null, to: nextRole?.name ?? null });
  }
  const { _id, firstName, lastName, email, phoneNumber, isVerified, role } = result.user;
  return { _id, firstName, lastName, email, ...(actorRole === "manager" && { phoneNumber }), isVerified, role };
}

export async function assignStudentByEmail(actor, rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!validAuthorizationEmail(email)) throw new AppError("Enter an email address.", 400);
  const matches = await User.find({ email }).collation({ locale: "en", strength: 2 }).select("_id").limit(2);
  if (matches.length !== 1) throw new AppError("A unique eligible account was not found.", 404);
  return updatePeopleRole(actor, String(matches[0]._id), "student");
}
