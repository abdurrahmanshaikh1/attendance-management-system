import { createClient } from "redis";
import connection from "./bullmq-connection.js";

export const redisClient = createClient({
  username: connection.username,
  password: connection.password,
  socket: {
    host: connection.host,
    port: connection.port,
    tls: Boolean(connection.tls),
    connectTimeout: 5000,
    reconnectStrategy: (attempt) => attempt < 3 ? 300 * (attempt + 1) : false,
  },
});
redisClient.on("error", (error) => console.error("Redis error:", error.code ?? error.name));

export async function connectRedis() {
  try {
    await redisClient.connect();
    await redisClient.ping();
    console.log("Redis connected");
  } catch (error) {
    throw new Error(`Redis connection failed (${error.code ?? error.name}).`);
  }
}
