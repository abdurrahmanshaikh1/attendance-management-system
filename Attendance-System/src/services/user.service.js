import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { getEmailQueue } from "../queues/emailQueue.js";
import config from "../config/environment.js";
import MongoUserRepository from "../repositories/implementations/mongoUserRepository.js";
import Role from "../models/role.model.js";
import User from "../models/user.model.js";
import AuthorizedMember from "../models/authorizedMember.model.js";
import { AppError } from "../utils/errors.js";
import { isValidFaceDescriptor } from "../utils/faceDescriptor.js";
import {
  emailVerificationToken, passwordResetToken, publicAccount, readPasswordResetToken,
} from "./sessionAuth.service.js";
import {
  emailPattern, findClaimAuthorization, findSignupAuthorization, normalizeEmail, validPassword,
} from "./authorizedMember.service.js";

const editableFields = ["firstName", "lastName", "phoneNumber"];

function profileFields(input) {
  const fields = {};
  for (const field of editableFields) {
    if (input[field] === undefined) continue;
    const value = typeof input[field] === "string" ? input[field].trim() : "";
    if (!value || value.length > 100 || (field === "phoneNumber" && value.startsWith("demo:"))) {
      throw new AppError(`Invalid ${field}.`, 400);
    }
    fields[field] = value;
  }
  return fields;
}

export function verificationDeliveryEnabled() {
  return Boolean(config.BREVO_API_KEY && config.BREVO_SENDER_EMAIL);
}

function queueAuthEmail(name, data) {
  return getEmailQueue().add(name, data, {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

export async function queueVerification(user, authorizationId) {
  if (!verificationDeliveryEnabled()) {
    throw new AppError("Email verification is unavailable. Contact your manager.", 503);
  }
  try {
    await queueAuthEmail("verification-mail", {
      id: String(user._id),
      email: user.email,
      token: emailVerificationToken(user, authorizationId),
    });
  } catch {
    throw new AppError("Verification email could not be queued. Try again later.", 503);
  }
}

class UserService {
  constructor() {
    this.UserRepository = new MongoUserRepository();
  }

  async createUser(input) {
    if (!verificationDeliveryEnabled()) {
      throw new AppError("Registration is unavailable because verification email is not configured. No account was created. Contact your manager.", 503);
    }
    const email = normalizeEmail(input.email);
    if (!emailPattern.test(email) || !validPassword(input.password)) {
      throw new AppError("Enter a valid email and a password of at least eight characters and at most 72 bytes.", 400);
    }
    const profile = profileFields(input);
    if (editableFields.some((field) => !profile[field])) throw new AppError("All profile fields are required.", 400);
    if (!isValidFaceDescriptor(input.faceDescriptor)) throw new AppError("Capture your face to register.", 400);

    const existing = await this.UserRepository.findUserbyEmail(email);
    if (existing) throw new AppError("An account already uses this email.", 409);
    const authorization = await findSignupAuthorization(email);
    let user;
    try {
      user = await User.create({
        ...profile, email, password: input.password, faceDescriptor: input.faceDescriptor,
        ...(authorization && { membershipClaim: { authorizationId: authorization._id } }),
      });
    } catch (error) {
      if (error.code === 11000) throw new AppError("An account already uses this email or phone number.", 409);
      throw error;
    }
    try {
      await queueVerification(user);
    } catch {
      throw new AppError("Your account was created, but the verification email could not be queued. Use Resend verification email on the sign-in page.", 503);
    }
    return publicAccount(user);
  }

  async login(email, password) {
    if (!emailPattern.test(normalizeEmail(email)) || typeof password !== "string" || Buffer.byteLength(password) > 72) {
      throw new AppError("Invalid email or password.", 401);
    }
    const user = await this.UserRepository.findUserbyEmail(normalizeEmail(email));
    if (!user || !(await user.comparePassword(password))) throw new AppError("Invalid email or password.", 401);
    return user;
  }

  async resendVerification(email, password) {
    const user = await this.login(email, password);
    const authorization = await findClaimAuthorization(user._id, user.email);
    if (!user.isVerified || authorization) {
      await queueVerification(user, authorization?.approvedUserId && authorization._id);
    }
  }

  async requestPasswordReset(input) {
    if (!verificationDeliveryEnabled()) throw new AppError("Password reset email is unavailable. Contact your manager.", 503);
    const email = normalizeEmail(input);
    if (email.length > 254 || !emailPattern.test(email)) throw new AppError("Enter a valid email address.", 400);
    const user = await User.findOne({ email, isVerified: true })
      .collation({ locale: "en", strength: 2 }).select("email credentialVersion");
    if (!user) return;
    try {
      await queueAuthEmail("password-reset-mail", { email: user.email, token: passwordResetToken(user) });
    } catch (error) {
      console.error("Password reset email could not be queued:", error.code ?? error.name);
    }
  }

  async resetPassword(token, newPassword) {
    if (!validPassword(newPassword)) throw new AppError("Use a new password of at least eight characters and at most 72 bytes.", 400);
    const { id, pv } = readPasswordResetToken(token);
    const version = pv === 0
      ? { $or: [{ credentialVersion: 0 }, { credentialVersion: { $exists: false } }] }
      : { credentialVersion: pv };
    const result = await User.updateOne(
      { _id: id, isVerified: true, ...version },
      { $set: { password: await bcrypt.hash(newPassword, 10) }, $inc: { credentialVersion: 1 } },
    );
    if (!result.modifiedCount) throw new AppError("This password reset link is invalid or has expired. Request a new link.", 400);
  }

  async changePassword(userId, currentPassword, newPassword) {
    if (!validPassword(newPassword)) throw new AppError("Use a new password of at least eight characters and at most 72 bytes.", 400);
    if (typeof currentPassword !== "string" || Buffer.byteLength(currentPassword) > 72) {
      throw new AppError("Enter your current password.", 400);
    }
    const user = await User.findById(userId).select("+password");
    if (!user || !(await user.comparePassword(currentPassword))) throw new AppError("Your current password is incorrect.", 401);
    if (await user.comparePassword(newPassword)) throw new AppError("Choose a different password.", 400);

    const password = await bcrypt.hash(newPassword, 10);
    const result = await User.updateOne(
      { _id: userId, password: user.password },
      { $set: { password }, $inc: { credentialVersion: 1 } },
    );
    if (!result.modifiedCount) throw new AppError("Your credentials changed. Sign in again and retry.", 409);
  }

  async update(userId, input) {
    const fields = profileFields(input ?? {});
    const user = await User.findByIdAndUpdate(userId, fields, { returnDocument: "after", runValidators: true })
      .populate("roleId secondaryRoleId", "name description");
    if (!user) throw new AppError("User not found.", 404);
    return publicAccount(user);
  }

  async enrollFace(userId, password, faceDescriptor) {
    if (!isValidFaceDescriptor(faceDescriptor)) throw new AppError("Capture your face to continue.", 400);
    if (typeof password !== "string" || Buffer.byteLength(password) > 72) throw new AppError("Current password is required.", 400);
    const user = await User.findById(userId).select("+password");
    if (!user || !(await user.comparePassword(password))) throw new AppError("Invalid password.", 401);
    const result = await User.updateOne({ _id: userId, "faceDescriptor.0": { $exists: false } }, { $set: { faceDescriptor } });
    if (!result.modifiedCount) throw new AppError("Face verification is already set up.", 409);
  }

  async updateUserRole(userId, newRoleId) {
    if (!mongoose.isValidObjectId(newRoleId) && typeof newRoleId !== "string") throw new AppError("Invalid role.", 400);
    const role = mongoose.isValidObjectId(newRoleId)
      ? await Role.findById(newRoleId)
      : await Role.findOne({ name: newRoleId });
    if (!role || !["user", "student", "teacher", "manager"].includes(role.name)) {
      throw new AppError("Choose an assignable role.", 400);
    }
    if (!mongoose.isValidObjectId(userId)) throw new AppError("User not found.", 404);
    const previous = await User.findById(userId).select("roleId secondaryRoleId +membershipClaim")
      .populate({ path: "roleId", select: "name", transform: (currentRole, id) => currentRole ?? id });
    if (!previous) throw new AppError("User not found.", 404);
    if (previous.roleId?.name === "admin" || previous.secondaryRoleId) {
      throw new AppError("The reserved administrative role assignment cannot be changed here.", 403);
    }
    const conflict = () => new AppError("This account's role changed or a membership claim is in progress. Reload and retry.", 409);
    const claim = previous.membershipClaim;
    let claimGuard = { "membershipClaim.startedAt": null };
    if (claim?.startedAt) {
      if (!claim.appliedAt || !await AuthorizedMember.exists({ _id: claim.authorizationId, claimedUserId: userId })) throw conflict();
      claimGuard = { "membershipClaim.authorizationId": claim.authorizationId, "membershipClaim.appliedAt": claim.appliedAt };
    }
    const user = await User.findOneAndUpdate(
      { _id: userId, roleId: previous.roleId?._id ?? previous.roleId ?? null, secondaryRoleId: null, ...claimGuard },
      { roleId: role._id },
      { returnDocument: "after" },
    ).populate("roleId", "name description");
    if (!user) throw conflict();
    return publicAccount(user);
  }

  getAllTeachers() {
    return this.UserRepository.getAllTeachers();
  }

  getAllUsers(page = 1, limit = 10, search = "") {
    return this.UserRepository.getAllUsers(page, limit, search);
  }

  getAllStudents() {
    return this.UserRepository.getAllStudents();
  }
}

export default UserService;
