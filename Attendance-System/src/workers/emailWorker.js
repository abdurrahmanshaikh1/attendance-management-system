import {sendAttendanceEmail} from "../services/attendanceEmail.service.js";
import { Worker } from "bullmq";
import connection from "../config/bullmq-connection.js";
import config from "../config/environment.js";
import { sendPasswordResetEmail, sendVerificationEmail } from "../services/emailServices/sendVerificationEmail.js";

export function startEmailWorker() {
  const worker = new Worker("email", async (job) => {
    if(job.name==="attendance-mail")return sendAttendanceEmail(job.data);
    if(job.name==="password-reset-mail")return sendPasswordResetEmail(job.data);
    if (job.name === "verification-mail" && job.data.token) {
      await sendVerificationEmail(job.data);
    }
  }, { connection, prefix: config.EMAIL_QUEUE_PREFIX, concurrency: 5 });
  worker.on("failed", (job, error) => console.error("Email job failed:", job?.id, error.response?.status ?? error.code ?? error.name));
  worker.on("error", (error) => console.error("Email worker error:", error.code ?? error.name));
  return worker;
}
