import mongoose from "mongoose";
import User from "../models/user.model.js";
import Role from "../models/role.model.js";
import AuthorizedMember from "../models/authorizedMember.model.js";
import { enrollmentModel } from "../models/enrollment.model.js";
import { AppError } from "../utils/errors.js";
import { claimAvailability, validateClass, validPassword } from "./authorizedMember.service.js";
import { readEmailVerificationToken } from "./sessionAuth.service.js";

export async function verifyRegistration(token, password) {
  const { id, email, authorizationId } = readEmailVerificationToken(token);
  const identity = { _id: id, email };
  const account = await User.findOne(identity).select("isVerified +signupPasswordRequired +password +membershipClaim +provisionedRoleId");
  if (!account) throw new AppError("Verification link is invalid.", 400);

  // Keep existing verification links and reviewed-account claims working for earlier registrations.
  if (!account.signupPasswordRequired) {
    await User.updateOne(identity, { $set: { isVerified: true } });
  } else if (!account.isVerified) {
    if (!password) throw new AppError("Enter the password used when the account was created.", 428);
    if (!validPassword(password) || !await account.comparePassword(password)) {
      throw new AppError("The registration password is incorrect.", 400);
    }
    const pending = { ...identity, isVerified: false, roleId: null, secondaryRoleId: null, password: account.password };
    await mongoose.connection.transaction(async (session) => {
      if (!await User.exists(pending).session(session)) return;
      const member = !account.provisionedRoleId && await AuthorizedMember.findOne({
        normalizedEmail: email,
        state: "active", revokedAt: null, approvedUserId: null, claimStartedAt: null, claimingUserId: null, claimedUserId: null,
      }).session(session);
      const role = member
        ? await Role.findOne({ name: member.role }).session(session)
        : account.provisionedRoleId && await Role.findOne({
          _id: account.provisionedRoleId, name: { $in: ["teacher", "student"] },
        }).session(session);
      if ((member || account.provisionedRoleId) && !role) {
        throw new AppError("The membership role is unavailable. Contact your Manager.", 503);
      }
      const now = new Date();
      if (member) {
        if (member.role === "student") {
          const classId = await validateClass(member.classId, session);
          const enrollment = await enrollmentModel.findOne({ student: id, class: classId, course: null }).select("+membershipAuthorizationId").session(session);
          if (enrollment && (enrollment.status !== "active" ||
              (enrollment.membershipAuthorizationId && !enrollment.membershipAuthorizationId.equals(member._id)))) {
            throw new AppError("The existing class enrollment requires Manager review.", 409);
          }
          await enrollmentModel.updateOne({ student: id, class: classId, course: null }, {
            $set: { membershipAuthorizationId: member._id },
            $setOnInsert: { status: "active", enrolledBy: member.updatedBy },
          }, { upsert: true, session });
        }
        // Writing the authorization in this transaction serializes verification with revocation.
        await AuthorizedMember.updateOne({ _id: member._id }, {
          $set: { claimStartedAt: now, claimedAt: now, claimingUserId: id, claimedUserId: id },
        }, { session });
      }
      await User.updateOne(pending, {
        $set: {
          isVerified: true,
          ...(role && { roleId: role._id }),
          ...(member && { membershipClaim: { authorizationId: member._id, startedAt: now, appliedAt: now } }),
        },
        $unset: { provisionedRoleId: "", ...(!member && { membershipClaim: "" }) },
        $inc: { credentialVersion: 1 },
      }, { session });
    }, { writeConcern: { w: "majority" } });
  }

  const verified = await User.findOne({ ...identity, isVerified: true }).select("roleId").populate("roleId", "name");
  if (!verified) throw new AppError("The account changed. Reopen the link and retry.", 409);
  const claim = await claimAvailability(id, email, authorizationId);
  const role = verified.roleId?.name;
  return {
    ...claim,
    ...(account.signupPasswordRequired && role && role !== "user" && { role }),
    ...((!role || role === "user") && !claim.claimAvailable && !claim.claimBlocked && { pendingAccess: true }),
  };
}
