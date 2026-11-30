import mongoose from "mongoose";
import { getEmailQueue } from "../queues/emailQueue.js";
import config from "../config/environment.js";
import MongoUserRepository from "../repositories/implementations/mongoUserRepository.js";
import Role from "../models/role.model.js";
import User from "../models/user.model.js";
import { AppError } from "../utils/errors.js";
import { emailVerificationToken, findAccount, publicAccount } from "./sessionAuth.service.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
const validPassword = (value) => typeof value === "string" && value.length >= 8 && Buffer.byteLength(value) <= 72;
const validDescriptor = (value) => Array.isArray(value) && value.length === 128 && value.every(Number.isFinite);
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

async function queueVerification(user) {
  if (!config.BREVO_API_KEY || !config.BREVO_SENDER_EMAIL) {
    throw new AppError("Email verification is unavailable. Contact your manager.", 503);
  }
  await getEmailQueue().add("verification-mail", {
    id: String(user._id),
    email: user.email,
    token: emailVerificationToken(user),
  }, {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

class UserService {
  constructor() {
    this.UserRepository = new MongoUserRepository();
  }

  async createUser(input) {
    if (!config.BREVO_API_KEY || !config.BREVO_SENDER_EMAIL) {
      throw new AppError("Registration requires email verification. Contact your manager.", 503);
    }
    const email = normalizeEmail(input.email);
    if (!emailPattern.test(email) || !validPassword(input.password)) {
      throw new AppError("Enter a valid email and a password of at least eight characters and at most 72 bytes.", 400);
    }
    const profile = profileFields(input);
    if (editableFields.some((field) => !profile[field])) throw new AppError("All profile fields are required.", 400);
    if (!validDescriptor(input.faceDescriptor)) throw new AppError("Capture your face to register.", 400);

    const existing = await this.UserRepository.findUserbyEmail(email);
    if (existing) throw new AppError("An account already uses this email.", 409);
    const user = await User.create({ ...profile, email, password: input.password, faceDescriptor: input.faceDescriptor });
    try {
      await queueVerification(user);
    } catch {
      throw new AppError("Account created. Sign in to request a new verification email.", 503);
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
    if (!user.isVerified) await queueVerification(user);
  }

  async update(userId, input) {
    const fields = profileFields(input ?? {});
    const user = await User.findByIdAndUpdate(userId, fields, { returnDocument: "after", runValidators: true })
      .populate("roleId", "name description");
    if (!user) throw new AppError("User not found.", 404);
    return publicAccount(user);
  }

  async enrollFace(userId, password, faceDescriptor) {
    if (!validDescriptor(faceDescriptor)) throw new AppError("Capture your face to continue.", 400);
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
    const previous = await findAccount(userId);
    if (!previous) throw new AppError("User not found.", 404);
    if (previous.roleId?.name === "admin") throw new AppError("The reserved admin role cannot be reassigned.", 403);
    const user = await User.findByIdAndUpdate(userId, { roleId: role._id }, { returnDocument: "after" }).populate("roleId", "name description");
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
