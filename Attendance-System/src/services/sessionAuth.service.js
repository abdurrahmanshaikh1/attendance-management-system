import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import config from "../config/environment.js";
import { redisClient } from "../config/redis.js";
import User from "../models/user.model.js";
import "../models/role.model.js";
import { AppError } from "../utils/errors.js";

const key = (id) => `auth:session:${id}`;
const invalidSession = () => new AppError("Session expired. Sign in again.", 401);
export const accessLifetime = 15 * 60;

export async function findAccount(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return User.findById(id).populate("roleId secondaryRoleId", "name description");
}

export function roleNames(user) {
  const primary = user.roleId?.name || "user";
  const secondary = user.secondaryRoleId?.name;
  const roles = [primary];
  if ((primary === "manager" && secondary === "admin") ||
      (primary === "admin" && secondary === "manager")) roles.push(secondary);
  return roles;
}

export function publicAccount(user) {
  const { _id, firstName, lastName, email, phoneNumber, isVerified, roleId, faceDescriptor } = user;
  const role = roleId?.name
    ? { _id: roleId._id, name: roleId.name, description: roleId.description }
    : null;
  return {
    _id, firstName, lastName, email, isVerified, role, roles: roleNames(user),
    phoneNumber: phoneNumber?.startsWith("demo:") ? null : phoneNumber,
    hasFaceDescriptor: faceDescriptor?.length === 128,
  };
}

function verify(token, kind) {
  try {
    const secret = kind === "refresh" ? config.REFRESH_SECRET : config.JWT_SECRET;
    const claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (claims.kind === kind && claims.id && (!["access", "refresh"].includes(kind) || claims.sid)) return claims;
  } catch {
    throw invalidSession();
  }
  throw invalidSession();
}

export function readAccessToken(req) {
  return req.cookies?.token || req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
}

export async function authenticate(accessToken, refreshToken) {
  const kind = refreshToken ? "refresh" : "access";
  const claims = verify(refreshToken || accessToken, kind);
  const current = await redisClient.get(key(claims.sid));
  if (!current || (refreshToken && current !== claims.jti)) throw invalidSession();
  const user = await findAccount(claims.id);
  if (!user || (claims.pv ?? 0) !== (user.credentialVersion ?? 0)) throw invalidSession();
  return user;
}

export async function issueSession(account, previousRefresh) {
  const previous = previousRefresh ? verify(previousRefresh, "refresh") : null;
  const user = publicAccount(account);
  const pv = account.credentialVersion ?? 0;
  if (previous && (previous.id !== String(user._id) || (previous.pv ?? 0) !== pv)) throw invalidSession();
  const sid = previous?.sid || randomUUID();
  const jti = randomUUID();
  const identity = { id: String(user._id), sid, pv };
  const token = jwt.sign({ ...identity, kind: "access" }, config.JWT_SECRET, { expiresIn: accessLifetime });
  const refreshToken = jwt.sign({ ...identity, kind: "refresh", jti }, config.REFRESH_SECRET, {
    expiresIn: config.REFRESH_EXPIRES,
  });
  const refreshLifetime = jwt.decode(refreshToken).exp - Math.floor(Date.now() / 1000);
  if (previous) {
    const rotated = await redisClient.eval(
      "if redis.call('get', KEYS[1]) ~= ARGV[1] then return 0 end redis.call('set', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1",
      { keys: [key(sid)], arguments: [previous.jti, jti, String(refreshLifetime)] },
    );
    if (!rotated) throw invalidSession();
  } else {
    await redisClient.setEx(key(sid), refreshLifetime, jti);
  }
  return { user, token, refreshToken, refreshLifetime };
}

export async function revokeSession(accessToken, refreshToken) {
  for (const [token, kind] of [[accessToken, "access"], [refreshToken, "refresh"]]) {
    let claims;
    try {
      claims = verify(token, kind);
    } catch {
      continue;
    }
    await redisClient.del(key(claims.sid));
    return;
  }
}

export function emailVerificationToken(user, authorizationId) {
  return jwt.sign({
    id: String(user._id), email: user.email, kind: "verify-email",
    ...(authorizationId && { authorizationId: String(authorizationId) }),
  }, config.JWT_SECRET, {
    expiresIn: "24h",
  });
}

export function readEmailVerificationToken(token) {
  try {
    const claims = verify(token, "verify-email");
    if (mongoose.isValidObjectId(claims.id) && typeof claims.email === "string" &&
        (claims.authorizationId === undefined || mongoose.isValidObjectId(claims.authorizationId))) return claims;
  } catch {
    // Use the same response for expired, malformed, or unrelated tokens.
  }
  throw new AppError("The verification link is invalid or has expired. Request a new link.", 400);
}

export function passwordResetToken(user) {
  return jwt.sign({
    id: String(user._id), pv: user.credentialVersion ?? 0, kind: "reset-password",
  }, config.JWT_SECRET, { expiresIn: "30m" });
}

export function readPasswordResetToken(token) {
  try {
    const claims = verify(token, "reset-password");
    if (mongoose.isValidObjectId(claims.id) && Number.isSafeInteger(claims.pv) && claims.pv >= 0) return claims;
  } catch {
    // Treat expired and malformed links the same way.
  }
  throw new AppError("This password reset link is invalid or has expired. Request a new link.", 400);
}
