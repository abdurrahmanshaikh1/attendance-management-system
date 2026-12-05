import assert from "node:assert/strict";
import { test } from "node:test";
import { effectiveRoles, signInDestination } from "../src/lib/roleAccess.ts";

test("Manager-only and Admin-only keep separate access and home redirects", () => {
  const manager = effectiveRoles("manager");
  const admin = effectiveRoles("admin");
  assert.deepEqual(manager, ["manager"]);
  assert.deepEqual(admin, ["admin"]);
  assert.equal(signInDestination("manager", manager, true, "/admin"), "/manager");
  assert.equal(signInDestination("admin", admin, true, "/manager/user"), "/admin");
});

test("combined access allows either dashboard without changing the primary home", () => {
  const roles = effectiveRoles("manager", ["manager", "admin", "student"]);
  assert.deepEqual(roles, ["manager", "admin"]);
  assert.equal(signInDestination("manager", roles, true, null), "/manager");
  assert.equal(signInDestination("manager", roles, true, "/admin"), "/admin");
  assert.equal(signInDestination("manager", roles, true, "/teacher"), "/manager");
  assert.equal(signInDestination("manager", roles, true, "/manager/../teacher"), "/manager");
  assert.equal(signInDestination("manager", roles, true, "//example.test"), "/manager");
  assert.equal(signInDestination("manager", roles, false, "/admin"), "/un-verified");
  assert.equal(signInDestination("admin", effectiveRoles("admin", roles), true, "/manager/user"), "/manager/user");
});

test("Teacher and Student sign-ins retain existing destinations", () => {
  assert.deepEqual(effectiveRoles("teacher", ["teacher", "admin"]), ["teacher"]);
  assert.equal(signInDestination("teacher", ["teacher"], true, "/teacher/lectures"), "/teacher/lectures");
  assert.equal(signInDestination("student", ["student"], true, "/attendance"), "/attendance");
  assert.equal(signInDestination("student", ["student"], true, "/admin"), "/");
});
