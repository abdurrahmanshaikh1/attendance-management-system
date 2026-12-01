import smartSessionRoute from "./routes/smartSession.route.js";
import leaveRoute from "./routes/leave.route.js";
import peopleRoute from "./routes/people.route.js";
import academicRoute from "./routes/academic.route.js";
import authorizedMemberRoute from "./routes/authorizedMember.route.js";
import { randomBytes } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import cookieParser from "cookie-parser";
import cors from "cors";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import config from "./config/environment.js";
import { redisClient } from "./config/redis.js";
import authRoute from "./routes/auth.route.js";
import classRoute from "./routes/class.route.js";
import roleRoute from "./routes/role.route.js";
import userRoute from "./routes/user.route.js";
import courseRoute from "./routes/course.route.js";
import enrollmentRoute from "./routes/enrollment.route.js";
import semesterRoute from "./routes/semester.route.js";
import holidayRoute from "./routes/holiday.route.js";
import timeTableRoute from "./routes/timeTable.route.js";
import lectureRoute from "./routes/lecture.route.js";
import attendanceRoute from "./routes/attendance.route.js";
import sessionRoute from "./routes/session.route.js";
import { authCookieOptions, setSessionCookies } from "./controllers/auth.controller.js";
import { issueSession } from "./services/sessionAuth.service.js";
import User from "./models/user.model.js";

const app = express();
const frontendOrigin = new URL(config.FRONTEND_URL).origin;
app.disable("x-powered-by");
// Trust only explicitly configured proxy IPs/subnets; never a blanket true value.
if(process.env.TRUSTED_PROXY_CIDRS)app.set("trust proxy",process.env.TRUSTED_PROXY_CIDRS.split(",").map(v=>v.trim()).filter(Boolean));
app.use(cors({ origin: frontendOrigin, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const origin = req.get("Origin");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin && origin !== frontendOrigin) {
    return res.status(403).json({ success: false, message: "Request origin is not allowed." });
  }
  next();
});

app.use("/api/auth", authRoute, userRoute);
app.use("/api/class", classRoute);
app.use("/api/academic", academicRoute);
app.use("/api/role", roleRoute);
app.use("/api/course", courseRoute);
app.use("/api/enrollment", enrollmentRoute);
app.use("/api/semester", semesterRoute);
app.use("/api/holiday", holidayRoute);
app.use("/api/timetable", timeTableRoute);
app.use("/api/lecture", lectureRoute);
app.use("/api/attendance", attendanceRoute);
app.use("/api/session", smartSessionRoute, sessionRoute);
app.use("/api/leaves",leaveRoute);
app.use("/api/people",peopleRoute);
app.use("/api/authorized-members", authorizedMemberRoute);

app.get("/", (req, res) => res.json({ service: "Attendance Management System" }));

app.get("/health", (_req, res) => {
  const ready = mongoose.connection.readyState === 1 && redisClient.isReady;
  res.set("Cache-Control", "no-store");
  res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable" });
});

if (config.CLIENTID && config.CLIENTSECRET) {
  const failure = `${frontendOrigin}/login?google=failed`;
  app.use(passport.initialize());
  passport.use(new GoogleStrategy({
    clientID: config.CLIENTID,
    clientSecret: config.CLIENTSECRET,
    callbackURL: `${frontendOrigin}/auth/google/callback`,
  }, async (_access, _refresh, profile, done) => {
    try {
      const details = profile._json;
      const email = details?.email?.toLowerCase();
      if (!details?.email_verified || !(email?.endsWith("@gmail.com") || details.hd)) return done(null, false);
      const account = await User.findOne({ email, isVerified: true })
        .collation({ locale: "en", strength: 2 }).populate("roleId", "name description");
      done(null, account || false);
    } catch (error) {
      done(error);
    }
  }));
  app.get("/auth/google", (req, res, next) => {
    const state = randomBytes(32).toString("hex");
    res.cookie("googleState", state, { ...authCookieOptions(), maxAge: 10 * 60 * 1000 });
    passport.authenticate("google", { state, scope: ["profile", "email"], session: false })(req, res, next);
  });
  app.get("/auth/google/callback", (req, res, next) => {
    res.clearCookie("googleState", authCookieOptions());
    if (!req.cookies.googleState || req.query.state !== req.cookies.googleState) return res.redirect(failure);
    next();
  }, passport.authenticate("google", { session: false, failureRedirect: failure }), async (req, res) => {
    setSessionCookies(res, await issueSession(req.user));
    res.redirect(frontendOrigin);
  });
} else {
  app.get("/auth/google", (req, res) => res.redirect(`${frontendOrigin}/login?google=unavailable`));
}

app.use((req, res) => res.status(404).json({ success: false, message: "Endpoint not found." }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.code === 11000 ? 409
    : error.name === "ValidationError" || error.name === "CastError" ? 400
    : Number.isInteger(error.statusCode) ? error.statusCode
    : Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error("Request failed", req.method, error.name, error.code ?? "");
  const message = error.code === 11000 ? "That record already exists."
    : status < 500 || error.statusCode === 503 ? error.message : "The request could not be completed.";
  res.status(status).json({ success: false, message });
});

export default app;
