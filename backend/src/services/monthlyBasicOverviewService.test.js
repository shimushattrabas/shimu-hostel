import assert from "node:assert/strict";
import test from "node:test";

import { getMonthlyBasicOverview } from "./monthlyBasicOverviewService.js";

const makeQuery = (value) => ({
  select() { return this; },
  async lean() { return structuredClone(value); },
});

test("uses total member counted meals for the monthly meal rate", async () => {
  const memberA = "000000000000000000000001";
  const memberB = "000000000000000000000002";

  const UserModel = {
    find() {
      return makeQuery([
        { _id: memberA, memberId: "M-A", name: "Member A", block: "A", room: "1", monthlyRent: 1000 },
        { _id: memberB, memberId: "M-B", name: "Member B", block: "B", room: "2", monthlyRent: 1000 },
      ]);
    },
  };
  const MealRecordModel = {
    find() {
      return makeQuery([
        {
          user: memberA,
          breakfast: { status: "verified", mealCount: 3, riceCount: 1 },
          lunch: { status: "verified", mealCount: 0, riceCount: 0 },
          dinner: { status: "verified", mealCount: 0, riceCount: 0 },
        },
        {
          user: memberB,
          breakfast: { status: "verified", mealCount: 8, riceCount: 2 },
          lunch: { status: "verified", mealCount: 0, riceCount: 0 },
          dinner: { status: "verified", mealCount: 0, riceCount: 0 },
        },
      ]);
    },
  };
  const EmptyQueryModel = {
    find() { return makeQuery([]); },
  };
  const MealExpenseModel = {
    find() {
      return makeQuery([
        { cashAmount: 600, creditAmount: 0 },
        { cashAmount: 400, creditAmount: 0 },
      ]);
    },
  };
  const MealCheckInModel = {
    find() {
      return makeQuery([
        { block: "A", status: "confirmed" },
        { block: "B", status: "confirmed" },
      ]);
    },
  };
  const BillingModel = {
    find() {
      return makeQuery([
        { member: memberA, minimumMealCount: 5 },
        { member: memberB, minimumMealCount: 5 },
      ]);
    },
  };
  const OverviewModel = {
    findOne() { return makeQuery(null); },
  };

  const result = await getMonthlyBasicOverview({
    account: { _id: "000000000000000000000099", role: "admin", isDemo: false },
    now: new Date("2026-12-24T00:00:00.000Z"),
    UserModel,
    MealRecordModel,
    DepositModel: EmptyQueryModel,
    RiceContributionModel: EmptyQueryModel,
    MealExpenseModel,
    MealMarketModel: EmptyQueryModel,
    MealCheckInModel,
    BillingModel,
    OverviewModel,
  });

  assert.equal(result.totalMealCount, 13);
  assert.equal(result.mealRate, 76.92);
  assert.equal(result.members[0].mealCount, 3);
  assert.equal(result.members[0].countedMealCount, 5);
  assert.equal(result.members[1].mealCount, 8);
  assert.equal(result.members[1].countedMealCount, 8);
});
