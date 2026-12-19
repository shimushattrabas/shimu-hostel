import assert from "node:assert/strict";
import test from "node:test";
import { getDashboardPathForAccount } from "./sessionRouting.js";

test("routes authenticated accounts using the backend role", () => {
  assert.equal(getDashboardPathForAccount({ role: "member" }), "/dashboard");
  assert.equal(getDashboardPathForAccount({ role: "manager" }), "/manager");
  assert.equal(
    getDashboardPathForAccount({
      role: "admin",
      hasManagerResponsibilities: true,
      managedBlocks: ["A"],
    }),
    "/admin"
  );
  assert.equal(getDashboardPathForAccount({ role: "unknown" }), null);
});
