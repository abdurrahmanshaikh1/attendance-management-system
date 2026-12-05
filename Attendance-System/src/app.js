import smartSessionRoute from "./routes/smartSession.route.js";
import leaveRoute from "./routes/leave.route.js";
import peopleRoute from "./routes/people.route.js";
import academicRoute from "./routes/academic.route.js";
import authorizedMemberRoute from "./routes/authorizedMember.route.js";
import { randomBytes } from "node:crypto";
import { isIP } from "node:net";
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

const callbackPath = "/auth/google/callback";
function resolveGoogleCallbackURL() {
  const production = config.IS_PRODUCTION;
  try {
    const callbackURL = config.GOOGLE_CALLBACK_URL
      ? new URL(config.GOOGLE_CALLBACK_URL)
      : new URL(callbackPath, config.RENDER_EXTERNAL_URL || (production ? undefined : frontendOrigin));
    const frontendURL = new URL(frontendOrigin);
    const allowedProtocol = (url) => url.protocol === "https:" || (!production && url.protocol === "http:");
    const hostname = callbackURL.hostname.replace(/\.$/, "");
    const frontendHost = frontendURL.hostname.replace(/\.$/, "");
    const productionCallback = hostname !== frontendHost && hostname !== "localhost" &&
      !hostname.endsWith(".localhost") && !isIP(hostname.replace(/^\[|\]$/g, ""));
    if (callbackURL.pathname === callbackPath && !callbackURL.search && !callbackURL.hash &&
        !callbackURL.username && !callbackURL.password &&
        allowedProtocol(callbackURL) && allowedProtocol(frontendURL) &&
        (!production || productionCallback)) {
      return callbackURL;
    }
  } catch {
    // A missing or malformed OAuth URL should only disable Google sign-in.
  }
  console.warn("Google OAuth requires FRONTEND_URL and a valid backend callback via RENDER_EXTERNAL_URL or GOOGLE_CALLBACK_URL (separate HTTPS host in production).");
}

app.use("/auth/google", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  next();
});

const callbackURL = config.CLIENTID && config.CLIENTSECRET ? resolveGoogleCallbackURL() : undefined;
if (callbackURL) {
  if (process.env.DEBUG_GOOGLE_OAUTH === "1") {
    console.info("[google-oauth] callbackURL =", callbackURL.href);
  }
  const failure = `${frontendOrigin}/login?google=failed`;
  const interrupted = `${frontendOrigin}/login?google=interrupted`;
  const completePath = "/auth/google/complete";
  const callbackOnFrontend = callbackURL.origin === frontendOrigin;
  app.use(passport.initialize());
  passport.use(new GoogleStrategy({
    clientID: config.CLIENTID,
    clientSecret: config.CLIENTSECRET,
    callbackURL: callbackURL.href,
  }, async (_access, _refresh, profile, done) => {
    try {
      const details = profile._json;
      const email = details?.email?.toLowerCase();
      if (!details?.email_verified) {
        console.info("[google-oauth] Google email is unverified");
        return done(null, false);
      }
      if (!(email?.endsWith("@gmail.com") || details.hd)) {
        console.info("[google-oauth] Google is not authoritative for the email");
        return done(null, false);
      }
      const emailCollation = { locale: "en", strength: 2 };
      const account = await User.findOne({ email, isVerified: true })
        .collation(emailCollation).populate("roleId secondaryRoleId", "name description");
      if (account) return done(null, account);

      // Keep the public response generic and log only a reason, without account data.
      const existing = await User.exists({ email }).collation(emailCollation)
        .exec().catch(() => undefined);
      console.info(existing === undefined ? "[google-oauth] Attendance account status unavailable"
        : existing ? "[google-oauth] Attendance account is unverified"
          : "[google-oauth] No matching attendance account");
      return done(null, false);
    } catch (error) {
      done(error);
    }
  }));
  app.get("/auth/google", (req, res, next) => {
    const state = randomBytes(32).toString("hex");
    res.cookie("googleState", state, { ...authCookieOptions(), maxAge: 10 * 60 * 1000 });
    passport.authenticate("google", { state, scope: ["profile", "email"], session: false })(req, res, next);
  });
  app.get(callbackOnFrontend ? callbackPath : completePath, (req, res, next) => {
    res.clearCookie("googleState", authCookieOptions());
    if (req.query.error || typeof req.query.code !== "string" || !req.query.code ||
        typeof req.query.state !== "string" || !req.query.state) return res.redirect(interrupted);
    if (!req.cookies.googleState) return res.redirect(`${frontendOrigin}/login?google=state-cookie-missing`);
    if (req.query.state !== req.cookies.googleState) return res.redirect(`${frontendOrigin}/login?google=state-mismatch`);
    next();
  }, passport.authenticate("google", { session: false, failureRedirect: failure }), async (req, res) => {
    setSessionCookies(res, await issueSession(req.user));
    res.redirect(frontendOrigin);
  }, (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    console.error("[google-oauth] Sign-in processing failed");
    return res.redirect(`${frontendOrigin}/login?google=processing-error`);
  });
  if (!callbackOnFrontend) {
    app.get(callbackPath, (req, res) => {
      // The frontend rewrite keeps state and session cookies scoped to the frontend host.
      const completeURL = new URL(completePath, frontendOrigin);
      const { code, state, error } = req.query;
      if (!error && typeof code === "string" && code && typeof state === "string" && state) {
        completeURL.searchParams.set("code", code);
        completeURL.searchParams.set("state", state);
      }
      res.redirect(completeURL.href);
    });
  }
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
