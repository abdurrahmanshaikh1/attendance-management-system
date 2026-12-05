import { authenticate, readAccessToken, roleNames } from "../services/sessionAuth.service.js";
import { AppError } from "../utils/errors.js";

export async function authMiddleware(req, res, next) {
  try {
    const user = await authenticate(readAccessToken(req));
    if (!user.isVerified) throw new AppError("Verify your email to continue.", 403);
    req.userId = String(user._id);
    req.roles = roleNames(user);
    [req.role] = req.roles;
    req.user = { _id: req.userId, email: user.email };
    next();
  } catch (error) {
    next(error);
  }
}

export const requireRole = (...roles) => (req, res, next) => {
  const role = req.roles.find(candidate => roles.includes(candidate));
  if (!role) return next(new AppError("You do not have access to this operation.", 403));
  req.role = role;
  next();
};
