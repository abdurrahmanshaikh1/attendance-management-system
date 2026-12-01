import { createHmac } from "node:crypto";
import config from "../config/environment.js";
import { redisClient } from "../config/redis.js";

const increment = "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return n";

export function authRateLimit(action, limit, seconds, identity = (req) => req.ip) {
  return async (req, res, next) => {
    const digest = createHmac("sha256", config.JWT_SECRET).update(String(identity(req))).digest("hex");
    const key = `auth:rate:${action}:${digest}`;
    const count = await redisClient.eval(increment, { keys: [key], arguments: [String(seconds)] });
    if (count <= limit) return next();

    const remaining = await redisClient.ttl(key);
    res.set("Retry-After", String(remaining > 0 ? remaining : 1));
    return res.status(429).json({ success: false, message: "Too many attempts. Wait before trying again." });
  };
}
