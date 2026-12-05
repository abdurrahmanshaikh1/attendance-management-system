import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { MongoClient } from "mongodb";
import { bootstrapManager } from "./bootstrap-manager.js";

const port = Number(process.env.TEST_BOOTSTRAP_MONGO_PORT);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, "Set the isolated replica set port.");
const email = "owner@example.test";

async function fixture(t, accounts = [{ email, isVerified: true }]) {
  const database = "attendance_bootstrap_test_" + randomUUID().replaceAll("-", "");
  const client = await MongoClient.connect(
    "mongodb://127.0.0.1:" + port + "/" + database + "?directConnection=true",
    { serverSelectionTimeoutMS: 10000 },
  );
  const db = client.db();
  t.after(async () => {
    try { await db.dropDatabase(); } finally { await client.close(); }
  });
  if (accounts.length) await db.collection("users").insertMany(accounts);
  return {
    db,
    run: (mode = "--check", accountEmail = email, expectedDb = database) =>
      bootstrapManager(client, { mode, database: expectedDb, email: accountEmail }),
  };
}

test("check is read-only; apply and rollback preserve all other fields", async t => {
  const { db, run } = await fixture(t, [{
    email, isVerified: true, firstName: "Test", credentialVersion: 2, faceDescriptor: [0.1],
  }]);
  const original = await db.collection("users").findOne();
  await assert.rejects(run("--apply", email, "wrong_database"), /does not match/);
  assert.equal(await run("--check", " OWNER@EXAMPLE.TEST "), "Eligible. No changes made.");
  assert.equal(await db.collection("roles").countDocuments(), 0);
  assert.equal(await db.collection("bootstrapoperations").countDocuments(), 0);
  assert.equal(await run("--apply"), "First Manager role assigned.");
  const roles = await db.collection("roles").find().toArray();
  assert.deepEqual(roles.map(role => role.name), ["manager"]);
  assert.deepEqual(await db.collection("users").findOne(), { ...original, roleId: roles[0]._id });
  await assert.rejects(run("--apply"), /already been used/);
  await assert.rejects(run("--rollback", "another@example.test"), /no longer matches/);
  assert.equal(await run("--rollback"), "Bootstrap role grant rolled back.");
  assert.deepEqual(await db.collection("users").findOne(), original);
  await assert.rejects(run("--apply"), /already been used/);
});

test("rejects missing, ambiguous, unverified, sample and already assigned accounts", async t => {
  const { db, run } = await fixture(t, []);
  await assert.rejects(run("--apply"), /Register the account/);
  const users = db.collection("users");
  const inserted = await users.insertOne({ email, isVerified: false });
  await assert.rejects(run("--apply"), /must be verified/);
  await users.updateOne({ _id: inserted.insertedId }, { $set: { isVerified: true, isSample: true } });
  await assert.rejects(run("--apply"), /real account/);
  const role = await db.collection("roles").insertOne({ name: "admin" });
  await users.updateOne({ _id: inserted.insertedId }, { $set: { isSample: false, roleId: role.insertedId } });
  await assert.rejects(run("--apply"), /already has a role/);
  await users.insertOne({ email: email.toUpperCase(), isVerified: true });
  await assert.rejects(run("--apply"), /More than one account/);
  assert.equal(await db.collection("roles").countDocuments({ name: "manager" }), 0);
  assert.equal(await db.collection("bootstrapoperations").countDocuments(), 0);
});

test("rejects an existing Manager or active membership authorization", async t => {
  const { db, run } = await fixture(t);
  await db.collection("authorizedmembers").insertOne({ normalizedEmail: email, state: "active", role: "student" });
  await assert.rejects(run("--apply"), /active membership/);
  const manager = await db.collection("roles").insertOne({ name: "manager" });
  await db.collection("users").insertOne({ email: "existing@example.test", roleId: manager.insertedId });
  await assert.rejects(run("--apply"), /Manager account already exists/);
});

test("concurrent grants can create only one Manager", async t => {
  const second = "second@example.test";
  const { db, run } = await fixture(t, [email, second].map(address => ({ email: address, isVerified: true })));
  // Precreate collections to match an initialized database and exercise the singleton write conflict.
  await db.createCollection("roles");
  await db.createCollection("bootstrapoperations");
  const results = await Promise.allSettled([run("--apply"), run("--apply", second)]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  const manager = await db.collection("roles").findOne({ name: "manager" });
  assert.equal(await db.collection("roles").countDocuments({ name: "manager" }), 1);
  assert.equal(await db.collection("users").countDocuments({ roleId: manager._id }), 1);
  assert.equal(await db.collection("bootstrapoperations").countDocuments(), 1);
});
