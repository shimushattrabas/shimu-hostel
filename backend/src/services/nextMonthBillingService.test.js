import assert from "node:assert/strict";
import test from "node:test";

import {
  distributeGasBill,
  saveNextMonthBilling,
} from "./nextMonthBillingService.js";

const ACCOUNT_ID = "000000000000000000000001";
const MEMBER_A = "00000000000000000000000a";
const MEMBER_B = "00000000000000000000000b";
const MEMBER_C = "00000000000000000000000c";
const NOW = new Date("2026-12-23T12:00:00.000Z");

const manager = (blocks = ["A", "B"]) => ({
  _id: ACCOUNT_ID,
  role: "manager",
  managerAssignmentStatus: "active",
  managerAssignmentBlock: blocks.length === 1 ? blocks[0] : null,
  managedBlocks: blocks,
  user: { block: blocks[0], name: "Current Manager" },
  isDemo: false,
});

const makeQuery = (getValue) => ({
  select() { return this; },
  sort() { return this; },
  async lean() { return getValue(); },
});

const createModels = (members) => {
  const saved = {
    billingOperations: [],
    gasPlan: null,
  };
  const UserModel = {
    find(filter) {
      return makeQuery(() => {
        let result = members;
        if (filter._id?.$in) {
          result = result.filter((member) => filter._id.$in.includes(String(member._id)));
        }
        if (filter.block?.$in) result = result.filter((member) => filter.block.$in.includes(member.block));
        if (filter.status) result = result.filter((member) => member.status === filter.status);
        if (filter.isDemo !== undefined) result = result.filter((member) => member.isDemo === filter.isDemo);
        return result;
      });
    },
  };
  const BillingModel = {
    async bulkWrite(operations) {
      saved.billingOperations.push(...operations);
    },
  };
  const GasDistributionModel = {
    async findOneAndUpdate(_filter, update) {
      saved.gasPlan = {
        ...update.$setOnInsert,
        ...update.$set,
      };
    },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  return { UserModel, BillingModel, GasDistributionModel, saved, startSession };
};

const member = (id, block) => ({
  _id: id,
  memberId: id.slice(-2),
  block,
  status: "active",
  isDemo: false,
});

const record = (memberId, { wifiAmount = 0, electricityAmount = 0, gasAmount = 0 } = {}) => ({
  memberId,
  wifiAmount,
  electricityAmount,
  gasAmount,
  khalaAmount: 0,
  totalAdditionalAmount: 9999,
});

test("gas equal distribution rounds to paisa and sums exactly to the entered total", () => {
  const shares = distributeGasBill({ totalAmount: 10, memberIds: [MEMBER_A, MEMBER_B, MEMBER_C] });
  assert.deepEqual(shares, [
    { memberId: MEMBER_A, amount: 3.34 },
    { memberId: MEMBER_B, amount: 3.33 },
    { memberId: MEMBER_C, amount: 3.33 },
  ]);
  assert.equal(shares.reduce((sum, share) => sum + share.amount, 0), 10);
});

test("saving calculates additional totals on the server and persists member and gas data", async () => {
  const models = createModels([member(MEMBER_A, "A")]);
  const result = await saveNextMonthBilling({
    account: manager(["A"]),
    billingMonth: "2027-01",
    records: [record(MEMBER_A, { wifiAmount: 10, electricityAmount: 4.25 })],
    gasDistribution: {
      totalAmount: 0,
      scope: "all",
      method: "equal",
      eligibleMemberIds: [MEMBER_A],
    },
    now: NOW,
    ...models,
  });
  const update = models.saved.billingOperations[0].updateOne.update.$set;
  assert.equal(update.totalAdditionalAmount, 14.25);
  assert.equal(result.totalAdditionalAmount, 14.25);
  assert.equal(models.saved.gasPlan.totalAmount, 0);
});

test("minimum meal count is persisted as a whole number and excluded from additional totals", async () => {
  const models = createModels([member(MEMBER_A, "A")]);
  const result = await saveNextMonthBilling({
    account: manager(["A"]),
    billingMonth: "2027-01",
    records: [{
      ...record(MEMBER_A, { wifiAmount: 100 }),
      minimumMealCount: 21,
    }],
    gasDistribution: null,
    now: NOW,
    ...models,
  });
  const update = models.saved.billingOperations[0].updateOne.update.$set;
  assert.equal(update.minimumMealCount, 21);
  assert.equal(update.totalAdditionalAmount, 100);
  assert.equal(result.totalAdditionalAmount, 100);
});

test("minimum meal rejects fractional and negative counts", async () => {
  const models = createModels([member(MEMBER_A, "A")]);
  for (const count of [-1, 1.5, "many"]) {
    await assert.rejects(saveNextMonthBilling({
      account: manager(["A"]),
      billingMonth: "2027-01",
      records: [{ ...record(MEMBER_A), minimumMealCount: count }],
      gasDistribution: null,
      now: NOW,
      ...models,
    }), { statusCode: 400 });
  }
});

test("manager billing can save members from both blocks", async () => {
  const models = createModels([member(MEMBER_A, "A"), member(MEMBER_B, "B")]);
  const result = await saveNextMonthBilling({
    account: manager(["A"]),
    billingMonth: "2027-01",
    records: [
      record(MEMBER_A, { electricityAmount: 20 }),
      record(MEMBER_B, { electricityAmount: 30 }),
    ],
    gasDistribution: null,
    now: NOW,
    ...models,
  });
  assert.equal(result.savedCount, 2);
  assert.equal(models.saved.billingOperations.length, 2);
});

test("member-wise billing can save a partial record without a gas distribution panel", async () => {
  const models = createModels([member(MEMBER_A, "A")]);
  const result = await saveNextMonthBilling({
    account: manager(["A"]),
    billingMonth: "2027-01",
    records: [record(MEMBER_A, { gasAmount: 9.99, otherAmount: 1.01 })],
    gasDistribution: null,
    now: NOW,
    ...models,
  });
  assert.equal(result.savedCount, 1);
  assert.equal(models.saved.billingOperations.length, 1);
});

test("billing is restricted to exactly the next month", async () => {
  const models = createModels([member(MEMBER_A, "A")]);
  await assert.rejects(saveNextMonthBilling({
    account: manager(["A"]),
    billingMonth: "2027-02",
    records: [record(MEMBER_A)],
    gasDistribution: null,
    now: NOW,
    ...models,
  }), { statusCode: 400 });
});

test("non-manager accounts cannot access persistent billing writes", async () => {
  const models = createModels([member(MEMBER_A, "A")]);
  await assert.rejects(saveNextMonthBilling({
    account: { _id: ACCOUNT_ID, role: "member", managedBlocks: [], user: { block: "A" } },
    billingMonth: "2027-01",
    records: [record(MEMBER_A)],
    gasDistribution: {
      totalAmount: 0,
      scope: "all",
      method: "equal",
      eligibleMemberIds: [MEMBER_A],
    },
    now: NOW,
    ...models,
  }), { statusCode: 403 });
});
