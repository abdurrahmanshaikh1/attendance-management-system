import assert from "node:assert/strict";
import { test } from "node:test";
import { readAttendanceToken } from "../src/lib/attendanceToken.ts";

const origin = "https://attendance.example.test";
const token = "a".repeat(64);

test("accepts raw tokens and extracts the token from a teacher's check-in link", () => {
  assert.equal(readAttendanceToken(token, origin), token);
  assert.equal(readAttendanceToken(origin + "/attendance#token=" + token, origin), token);
});

test("rejects foreign origins, incorrect routes, and malformed tokens", () => {
  for (const value of [
    "https://elsewhere.example.test/attendance#token=" + token,
    origin + "/other#token=" + token,
    origin + "/attendance?token=" + token,
    origin + "/attendance#token=invalid",
  ]) {
    assert.throws(() => readAttendanceToken(value, origin), /Scan a valid attendance QR code/);
  }
});
