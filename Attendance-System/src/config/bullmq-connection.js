import config from "./environment.js";

function redisUrlConnection(value) {
  let url;
  try {
    url = new URL(value);
    if (!["redis:", "rediss:"].includes(url.protocol) || !url.hostname || !["", "/", "/0"].includes(url.pathname)) throw new Error();
    return {
      host: url.hostname.replace(/^\[|\]$/g, ""),
      port: Number(url.port || 6379),
      username: decodeURIComponent(url.username) || undefined,
      password: decodeURIComponent(url.password) || undefined,
      ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    };
  } catch {
    throw new Error("REDIS_URL must be a valid redis or rediss connection URL for database 0.");
  }
}

export default process.env.REDIS_URL ? redisUrlConnection(process.env.REDIS_URL) : {
  host: config.REDIS_HOST || "127.0.0.1",
  port: Number(config.REDIS_PORT || 6379),
  username: process.env.REDIS_USERNAME || undefined,
  password: config.REDIS_PASSWORD || undefined,
  ...(process.env.REDIS_TLS === "true" ? { tls: {} } : {}),
};
