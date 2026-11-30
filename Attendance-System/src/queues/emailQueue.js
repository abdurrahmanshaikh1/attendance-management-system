import { Queue } from "bullmq";
import connection from "../config/bullmq-connection.js";

let queue;
export function getEmailQueue() {
  if (!queue) {
    queue = new Queue("email", { connection });
    queue.on("error", (error) => console.error("Email queue error:", error.code ?? error.name));
  }
  return queue;
}
