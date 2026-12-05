import UserService from "../services/user.service.js";
import User from "../models/user.model.js";
import config from "../config/environment.js";
import {
  accessLifetime, authenticate, issueSession, publicAccount, readAccessToken,
  readEmailVerificationToken, revokeSession,
} from "../services/sessionAuth.service.js";
import { AppError } from "../utils/errors.js";
import { claimAvailability, claimMembership } from "../services/authorizedMember.service.js";

export function authCookieOptions() {
  return { httpOnly: true, secure: config.IS_PRODUCTION, sameSite: "lax", path: "/" };
}

export function setSessionCookies(res, session) {
  const options = authCookieOptions();
  res.cookie("token", session.token, { ...options, maxAge: accessLifetime * 1000 });
  res.cookie("refreshToken", session.refreshToken, { ...options, maxAge: session.refreshLifetime * 1000 });
}

const users = new UserService();
export default {
  async register(req, res) {
    const { firstName, lastName, email, password, phoneNumber } = req.body ?? {};
    let { faceDescriptor } = req.body ?? {};
    if (typeof faceDescriptor === "string") {
      try {
        faceDescriptor = JSON.parse(faceDescriptor);
      } catch {
        throw new AppError("Invalid face descriptor.", 400);
      }
    }
    const user = await users.createUser({ firstName, lastName, email, password, phoneNumber, faceDescriptor });
    res.status(201).json({ success: true, data: { user } });
  },

  async login(req, res) {
    const { email, password } = req.body ?? {};
    const user = await users.login(email, password);
    const session = await issueSession(user);
    setSessionCookies(res, session);
    res.json({
      success: true,
      data: { user: session.user, token: session.token, refreshToken: session.refreshToken },
      expiresIn: accessLifetime,
    });
  },

  async refresh(req, res) {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) throw new AppError("Session expired. Sign in again.", 401);
    const user = await authenticate(null, refreshToken);
    const session = await issueSession(user, refreshToken);
    setSessionCookies(res, session);
    res.json({ success: true, data: { user: session.user }, expiresIn: accessLifetime });
  },

  async me(req, res) {
    let user;
    try {
      user = await authenticate(readAccessToken(req));
    } catch (error) {
      if (error.statusCode !== 401 || !req.cookies?.refreshToken) throw error;
      user = await authenticate(null, req.cookies.refreshToken);
    }
    res.json({ success: true, data: { user: publicAccount(user) } });
  },

  async verifyEmail(req, res) {
    const { id, email, authorizationId } = readEmailVerificationToken(req.body?.token);
    const result = await User.updateOne({ _id: id, email }, { $set: { isVerified: true } });
    if (!result.matchedCount) throw new AppError("Verification link is invalid.", 400);
    res.json({ success: true, ...await claimAvailability(id, email, authorizationId) });
  },

  async claimAuthorizedMembership(req, res) {
    await claimMembership(req.body?.token, req.body?.newPassword, req.body?.currentPassword);
    res.json({ success: true });
  },

  async resendVerification(req, res) {
    await users.resendVerification(req.body?.email, req.body?.password);
    res.json({ success: true });
  },

  async requestPasswordReset(req, res) {
    await users.requestPasswordReset(req.body?.email);
    res.status(202).json({ success: true });
  },

  async resetPassword(req, res) {
    await users.resetPassword(req.body?.token, req.body?.newPassword);
    res.json({ success: true });
  },

  async changePassword(req, res) {
    await users.changePassword(req.userId, req.body?.currentPassword, req.body?.newPassword);
    res.clearCookie("token", authCookieOptions());
    res.clearCookie("refreshToken", authCookieOptions());
    res.json({ success: true });
  },

  async logout(req, res) {
    await revokeSession(readAccessToken(req), req.cookies?.refreshToken);
    res.clearCookie("token", authCookieOptions());
    res.clearCookie("refreshToken", authCookieOptions());
    res.json({ success: true, message: "Signed out." });
  },
};
