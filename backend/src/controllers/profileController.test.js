import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Account from "../models/Account.js";
import { updateMyThemePreference } from "./profileController.js";

const originalFindById = Account.findById;

afterEach(() => {
  Account.findById = originalFindById;
});

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("theme preference endpoint rejects unsupported values without loading an account", async () => {
  Account.findById = () => {
    throw new Error("Invalid preference must be rejected before database access");
  };
  const res = createResponse();

  await updateMyThemePreference(
    { body: { themePreference: "sepia" }, account: { _id: "account-1" } },
    res,
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test("theme preference endpoint saves the authenticated account preference", async () => {
  let saved = false;
  const account = {
    isActive: true,
    themePreference: "system",
    async save() {
      saved = true;
    },
  };
  Account.findById = async (accountId) => {
    assert.equal(accountId, "account-2");
    return account;
  };
  const res = createResponse();

  await updateMyThemePreference(
    { body: { themePreference: "dark" }, account: { _id: "account-2" } },
    res,
  );

  assert.equal(saved, true);
  assert.equal(account.themePreference, "dark");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { success: true, themePreference: "dark" });
});
