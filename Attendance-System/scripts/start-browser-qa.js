import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import dotenv from "dotenv";
import { MongoClient, ObjectId } from "mongodb";

const fixturePath = process.argv[2];
if (!fixturePath) throw new Error("Pass the path to the isolated browser QA fixture JSON.");

const fixture = JSON.parse((await readFile(fixturePath, "utf8")).replace(/^\uFEFF/, ""));
if (typeof fixture.dbName !== "string" || !/^attendance_browser_[a-f0-9]{16}$/.test(fixture.dbName)
    || fixture.sensor?.email !== "sensor.student@attendance-qa.example.test"
    || !ObjectId.isValid(fixture.sensor.id)) {
  throw new Error("The fixture does not identify an isolated browser QA database and student.");
}

dotenv.config({ quiet: true });
for (const setting of ["BREVO_API_KEY", "BREVO_SENDER_EMAIL"]) {
  if (!process.env[setting]?.trim()) throw new Error(`Set ${setting} before starting registration QA.`);
}

const mongoUri = `mongodb://127.0.0.1:27017/${fixture.dbName}?directConnection=true`;
const mongo = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 3000 });
try {
  await mongo.connect();
  const student = await mongo.db().collection("users").findOne(
    { _id: new ObjectId(fixture.sensor.id), email: fixture.sensor.email },
    { projection: { _id: 1 } },
  );
  if (!student) throw new Error("The browser QA student was not found in the fixture database.");
} finally {
  await mongo.close();
}

Object.assign(process.env, {
  NODE_ENV: "development",
  PORT: "5100",
  LISTEN_HOST: "127.0.0.1",
  MONGO_URI: mongoUri,
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "6379",
  REDIS_URL: "",
  REDIS_USERNAME: "",
  REDIS_PASSWORD: "",
  REDIS_TLS: "false",
  EMAIL_QUEUE_PREFIX: `attendance-qa:${fixture.dbName}`,
  FRONTEND_URL: "http://localhost:3100",
  JWT_SECRET: randomBytes(32).toString("hex"),
  REFRESH_SECRET: randomBytes(32).toString("hex"),
});

await import("../server.js");
