import { Queue } from "bullmq";
import connection from "../config/bullmq-connection.js";
import config from "../config/environment.js";

let queue;
export function getEmailQueue() {
  if (!queue) {
    queue = new Queue("email", { connection, prefix: config.EMAIL_QUEUE_PREFIX });
    queue.on("error", (error) => console.error("Email queue error:", error.code ?? error.name));
  }
  return queue;
}
