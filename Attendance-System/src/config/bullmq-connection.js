import config from "./environment.js";

export default {
  host: config.REDIS_HOST || "127.0.0.1",
  port: Number(config.REDIS_PORT || 6379),
  username: process.env.REDIS_USERNAME || undefined,
  password: config.REDIS_PASSWORD || undefined,
  ...(process.env.REDIS_TLS === "true" ? { tls: {} } : {}),
};
