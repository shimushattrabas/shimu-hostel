import assert from "node:assert/strict";
import test from "node:test";

import {
  getCurrentManagerMonth,
  getManagerAssignmentStatus,
  getRoleAfterManagerActivation,
  isValidManagerMonth,
} from "./managerAssignmentRules.js";

test("manager month boundaries use Asia/Dhaka", () => {
  assert.equal(getCurrentManagerMonth(new Date("2026-12-31T18:30:00.000Z")), "2027-01");
});

test("validates responsibility month keys", () => {
  assert.equal(isValidManagerMonth("2027-01"), true);
  assert.equal(isValidManagerMonth("2027-13"), false);
  assert.equal(isValidManagerMonth("2027-1"), false);
});

test("reports scheduled, active, and settlement-pending responsibility", () => {
  const scheduled = { activatedAt: null, settledAt: null };
  const active = { activatedAt: new Date("2026-12-01T00:00:00.000Z"), settledAt: null };
  const replaced = { activatedAt: null, settledAt: new Date("2026-12-15T00:00:00.000Z"), closureReason: "replaced" };

  assert.equal(getManagerAssignmentStatus({ assignment: scheduled, currentMonth: "2026-12" }), "scheduled");
  assert.equal(getManagerAssignmentStatus({ assignment: active, currentMonth: "2026-12" }), "active");
  assert.equal(getManagerAssignmentStatus({ assignment: active, currentMonth: "2027-01" }), "awaiting_settlement");
  assert.equal(getManagerAssignmentStatus({ assignment: replaced, currentMonth: "2026-12" }), "replaced");
});

test("manager activation promotes members but preserves administrator role", () => {
  assert.equal(getRoleAfterManagerActivation("member"), "manager");
  assert.equal(getRoleAfterManagerActivation("admin"), "admin");
  assert.equal(getRoleAfterManagerActivation("manager"), "manager");
});
