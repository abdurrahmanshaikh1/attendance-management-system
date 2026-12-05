import SessionService from "./src/services/session.service.js";
import {attendanceSessionModel} from "./src/models/session.model.js";
import app from "./src/app.js";
import config from "./src/config/environment.js";
import { connecDb } from "./src/config/database.js";
import { ensureRoleDefinitions } from "./src/services/roleDefinitions.service.js";
import { connectRedis } from "./src/config/redis.js";
import { startEmailWorker } from "./src/workers/emailWorker.js";

try {
  for (const name of ["MONGO_URI", "JWT_SECRET", "REFRESH_SECRET"]) {
    if (!config[name]) throw new Error(`Set ${name} before starting the server.`);
  }
  if (config.JWT_SECRET === config.REFRESH_SECRET) throw new Error("Use distinct JWT secrets.");
  if (config.IS_PRODUCTION && new URL(config.FRONTEND_URL).protocol !== "https:") {
    throw new Error("Set FRONTEND_URL to the production HTTPS frontend origin.");
  }
  await connecDb();
  await ensureRoleDefinitions();
  await connectRedis();
  if (config.BREVO_API_KEY && config.BREVO_SENDER_EMAIL) startEmailWorker();
  let expiring=false;
  setInterval(async()=>{if(expiring)return;expiring=true;try{const expired=await attendanceSessionModel.find({status:"open",expiresAt:{$lte:new Date()}}).select("_id").limit(50);for(const s of expired)await new SessionService().closeSession(s._id);}catch(error){console.error("Session expiry processing failed",error.name);}finally{expiring=false;}},15000).unref();
  app.listen(config.PORT, process.env.LISTEN_HOST, () => console.log(`Attendance API listening on port ${config.PORT}`));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
