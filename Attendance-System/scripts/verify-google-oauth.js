import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import passport from "passport";

const frontend = "https://attendance-system-frontend-sandy.vercel.app";
const backend = "https://attendance-management-system-ymfr.onrender.com";
const mode = process.argv[2];
const callbackOverrides = {
  frontend: frontend + "/auth/google/callback",
  loopback: "https://127.0.0.1/auth/google/callback",
};

Object.assign(process.env, {
  RENDER: "true",
  NODE_ENV: "test",
  RENDER_EXTERNAL_URL: backend,
  FRONTEND_URL: frontend,
  GOOGLE_CALLBACK_URL: callbackOverrides[mode] || "",
  CLIENT_ID: "test-google-client",
  CLIENT_SECRET: "test-google-client-secret",
  JWT_SECRET: "test-access-secret",
  REFRESH_SECRET: "test-refresh-secret",
});

const { default: app } = await import("../src/app.js");
const { redisClient } = await import("../src/config/redis.js");
const { default: User } = await import("../src/models/user.model.js");

async function start(t) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    redirect: "manual",
    ...options,
  });
}

if (mode) {
  test("refuses a production callback on the frontend or loopback", async (t) => {
    const request = await start(t);
    const response = await request("/auth/google");
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), frontend + "/login?google=unavailable");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(response.headers.getSetCookie(), []);
  });
} else {
  test("Render OAuth uses the backend callback and validates state at completion", async (t) => {
    const request = await start(t);
    const response = await request("/auth/google");
    assert.equal(response.status, 302);
    const authorization = new URL(response.headers.get("location"));
    assert.equal(authorization.origin, "https://accounts.google.com");
    assert.equal(authorization.searchParams.get("redirect_uri"), backend + "/auth/google/callback");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    const state = authorization.searchParams.get("state");
    assert.match(state, /^[a-f0-9]{64}$/);
    const [stateCookie] = response.headers.getSetCookie();
    assert.ok(stateCookie.startsWith(`googleState=${state};`));
    assert.match(stateCookie, /; HttpOnly/);
    assert.match(stateCookie, /; Secure/);
    assert.match(stateCookie, /; SameSite=Lax/);
    assert.doesNotMatch(stateCookie, /; Domain=/i);

    const query = new URLSearchParams({ code: "provider/test-code", state });
    const callback = await request("/auth/google/callback?" + query);
    const completion = new URL(callback.headers.get("location"));
    assert.equal(completion.origin, frontend);
    assert.equal(completion.pathname, "/auth/google/complete");
    assert.equal(completion.searchParams.get("code"), "provider/test-code");
    assert.equal(completion.searchParams.get("state"), state);
    assert.deepEqual(callback.headers.getSetCookie(), []);

    const rejected = await request(completion.pathname + completion.search);
    assert.equal(rejected.headers.get("location"), frontend + "/login?google=failed");
    assert.match(rejected.headers.getSetCookie()[0], /^googleState=;/);
    assert.equal(rejected.headers.getSetCookie().length, 1);
  });

  test("a verified Google account receives the same session as password sign-in", async (t) => {
    const account = {
      _id: "507f1f77bcf86cd799439011",
      email: "attendance-test@gmail.com",
      firstName: "Attendance",
      lastName: "Test",
      isVerified: true,
      roleId: { name: "teacher" },
    };
    const strategy = passport._strategy("google");
    t.mock.method(strategy._oauth2, "getOAuthAccessToken", (code, params, callback) => {
      assert.equal(code, "mock-provider-code");
      assert.equal(params.redirect_uri, backend + "/auth/google/callback");
      callback(null, "mock-access", "mock-refresh", {});
    });
    t.mock.method(strategy, "userProfile", (_token, callback) => {
      callback(null, { _json: { email: account.email, email_verified: true } });
    });
    t.mock.method(User, "findOne", (filter) => {
      assert.deepEqual(filter, { email: account.email, isVerified: true });
      return { collation: () => ({ populate: async () => account }) };
    });
    t.mock.method(User, "findById", () => ({ populate: async () => account }));
    const sessions = new Map();
    t.mock.method(redisClient, "setEx", async (key, _ttl, value) => sessions.set(key, value));
    t.mock.method(redisClient, "get", async (key) => sessions.get(key));
    t.mock.method(redisClient, "del", async (key) => sessions.delete(key));

    const request = await start(t);
    const initiation = await request("/auth/google");
    const state = new URL(initiation.headers.get("location")).searchParams.get("state");
    const stateCookie = initiation.headers.getSetCookie()[0].split(";")[0];
    const query = new URLSearchParams({ code: "mock-provider-code", state });
    const response = await request("/auth/google/complete?" + query, {
      headers: { Cookie: stateCookie },
    });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), frontend);
    const cookies = response.headers.getSetCookie().filter((cookie) => !cookie.startsWith("googleState="));
    assert.equal(cookies.length, 2);
    for (const cookie of cookies) {
      assert.match(cookie, /; HttpOnly/);
      assert.match(cookie, /; Secure/);
      assert.match(cookie, /; SameSite=Lax/);
    }
    const headers = { Cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") };
    const identity = await request("/api/auth/me", { headers });
    assert.equal(identity.status, 200);
    assert.equal((await identity.json()).data.user.role.name, "teacher");
    assert.equal((await request("/api/auth/logout", { method: "POST", headers })).status, 200);
    assert.equal((await request("/api/auth/me", { headers })).status, 401);
  });
}
