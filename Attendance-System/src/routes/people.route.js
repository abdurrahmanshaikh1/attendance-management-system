import express from "express";
import { randomBytes } from "node:crypto";
import { authMiddleware, requireRole } from "../middlewares/authMiddleware..js";
import User from "../models/user.model.js";
import Role from "../models/role.model.js";
import { AppError } from "../utils/errors.js";
import { publicAccount } from "../services/sessionAuth.service.js";
import { queueVerification, verificationDeliveryEnabled } from "../services/user.service.js";
import { assignStudentByEmail, listPeople } from "../services/people.service.js";
import { normalizeEmail, validAuthorizationEmail } from "../services/authorizedMember.service.js";

const router = express.Router();
router.use(authMiddleware);
router.get("/", requireRole("manager", "teacher"), async (req, res) => {
  res.json(await listPeople(req, req.query));
});
router.post("/assign-student", requireRole("teacher"), async (req, res) => {
  if (req.body?.role !== undefined || req.body?.roleId !== undefined) {
    throw new AppError("This operation can only assign Student access.", 403);
  }
  res.json({ data: await assignStudentByEmail(req, req.body?.email) });
});
router.post("/", requireRole("manager"), async (req, res) => {
  const { firstName, lastName, phoneNumber, role: roleName } = req.body ?? {};
  const email = normalizeEmail(req.body?.email);
  const sample = req.body?.sample === true;
  if (!["teacher", "student"].includes(roleName) ||
      ![firstName, lastName, phoneNumber].every(value => typeof value === "string" && value.trim() && value.trim().length <= 100) ||
      !validAuthorizationEmail(email)) {
    throw new AppError("Enter a name, email, phone and Teacher or Student role.", 400);
  }
  if (sample && (!email.endsWith("@example.test") || !firstName.startsWith("Sample "))) {
    throw new AppError("Sample records need a Sample name and an @example.test email.", 400);
  }
  if (!sample && email.endsWith(".test")) throw new AppError("Reserved addresses must be labelled sample records.", 400);
  if (!sample && !verificationDeliveryEnabled()) throw new AppError("Verification email is unavailable. No account was created.", 503);
  const role = await Role.findOne({ name: roleName });
  if (!role) throw new AppError("Role not configured.", 409);
  if (await User.exists({ email }).collation({ locale: "en", strength: 2 })) throw new AppError("An account already uses this email.", 409);
  const password = randomBytes(24).toString("base64url");
  const user = await User.create({
    firstName, lastName, email, phoneNumber, password, faceDescriptor: [], isVerified: sample, isSample: sample,
    ...(sample ? { roleId: role._id } : { provisionedRoleId: role._id, signupPasswordRequired: true }),
  });
  let verificationQueued = false;
  if (!sample) {
    try {
      await queueVerification(user);
      verificationQueued = true;
    } catch (error) {
      console.error("Provisioned account verification could not be queued:", error.name);
    }
  }
  await user.populate("roleId");
  res.status(201).json({ data: publicAccount(user), initialPassword: password, verificationQueued });
});
export default router;
