import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

import MealRecord from "../models/MealRecord.js";
import {
  getManagerMealRecordsData,
  getManagerDailyMealRecordsData,
  saveManagerDailyMealRecordData,
} from "../services/mealService.js";
import {
  buildManagerDailyMealRecordsView,
  normalizeManagerGuestQuantities,
  normalizeManagerMealSlots,
  validateEditableMealDate,
} from "./managerMealEditing.js";
import {
  getManagerDailyMealRecords,
  saveManagerDailyMealRecord,
} from "../controllers/mealController.js";

const today = "2026-12-19";
const now = new Date("2026-12-19T17:00:00.000Z");
const slots = (overrides = {}) => ({
  breakfast: { meal: true, rice: true, riceCount: 1 },
  lunch: { meal: false, rice: false, riceCount: 4 },
  dinner: { meal: true, rice: true, riceCount: 1 },
  ...overrides,
});

const makeQuery = (getValue) => ({
  select() { return this; },
  lean: async () => structuredClone(getValue()),
});

const makeModels = (initialRecords = []) => {
  const members = [
    { _id: "user-a", memberId: "A-01", name: "Member A", block: "A", room: "2", status: "active", isDemo: false },
    { _id: "user-b", memberId: "B-01", name: "Member B", block: "B", room: "1", status: "active", isDemo: false },
  ];
  const records = new Map(initialRecords.map((record) => [
    `${record.user}:${record.date}:${record.isDemo}`,
    structuredClone(record),
  ]));

  const UserModel = {
    find(filter) {
      return makeQuery(() => members.filter((member) => (
        member.status === filter.status
        && member.isDemo === filter.isDemo
        && filter.block.$in.includes(member.block)
      )));
    },
    findOne(filter) {
      return makeQuery(() => members.find((member) => (
        member.memberId === filter.memberId
        && member.status === filter.status
        && member.isDemo === filter.isDemo
        && filter.block.$in.includes(member.block)
      )) || null);
    },
  };

  const MealRecordModel = {
    find(filter) {
      return makeQuery(() => [...records.values()].filter((record) => (
        filter.user.$in.includes(record.user)
        && (typeof filter.date === "string"
          ? record.date === filter.date
          : record.date >= filter.date.$gte && record.date <= filter.date.$lte)
        && record.isDemo === filter.isDemo
      )));
    },
    findOneAndUpdate(filter, update, options) {
      return {
        lean: async () => {
          const key = `${filter.user}:${filter.date}:${filter.isDemo}`;
          const existing = records.get(key);
          if (!existing && !options.upsert) return null;
          const saved = { ...existing, ...structuredClone(update.$set) };
          records.set(key, saved);
          return structuredClone(saved);
        },
      };
    },
  };

  return { UserModel, MealRecordModel, records };
};

const mockResponse = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("existing MealRecord schema supports fractional rice and one record per member/date/mode", async () => {
  const record = new MealRecord({
    user: new mongoose.Types.ObjectId(),
    date: today,
    block: "A",
    isDemo: false,
    breakfast: { status: "verified", mealCount: 1, riceCount: 1.3333 },
    lunch: { status: "verified", mealCount: 0, riceCount: 0 },
    dinner: { status: "verified", mealCount: 1, riceCount: 1.5 },
    status: "verified",
  });
  const uniqueRecordIndex = MealRecord.schema.indexes().some(([keys, options]) => (
    keys.user === 1 && keys.date === 1 && keys.isDemo === 1 && options.unique
  ));

  await assert.doesNotReject(() => record.validate());
  assert.equal(uniqueRecordIndex, true);
});

test("allows only valid current-month dates up to today", () => {
  assert.equal(validateEditableMealDate(today, today), today);
  assert.throws(() => validateEditableMealDate("2026-12-20", today), { statusCode: 400 });
  assert.throws(() => validateEditableMealDate("2026-11-30", today), { statusCode: 400 });
  assert.throws(() => validateEditableMealDate("2026-02-30", today), { statusCode: 400 });
});

test("normalizes rice presets and enforces meal/rice dependencies", () => {
  const normalized = normalizeManagerMealSlots(slots({
    breakfast: { meal: true, mealCount: 2, rice: true, riceCount: 4 / 3 },
    lunch: { meal: true, rice: true, riceCount: 4 / 3 },
    dinner: { meal: false, rice: false, riceCount: 2 },
  }));
  assert.equal(normalized.breakfast.riceCount, normalized.lunch.riceCount);
  assert.equal(normalized.breakfast.riceCount, 1.3333);
  assert.equal(normalized.breakfast.mealCount, 2);
  assert.equal(normalized.dinner.mealCount, 0);
  assert.equal(normalized.dinner.riceCount, 0);
  assert.equal(normalizeManagerMealSlots(slots({
    breakfast: { meal: true, rice: true, riceCount: 2.75 },
  })).breakfast.riceCount, 2.75);
  assert.equal(normalizeManagerMealSlots(slots({
    breakfast: { meal: true, rice: true, riceCount: 1.335 },
  })).breakfast.riceCount, 1.335);
  assert.equal(normalizeManagerMealSlots(slots({
    breakfast: { meal: true, rice: true, riceCount: 1.33 },
  })).breakfast.riceCount, 1.33);
  assert.throws(
    () => normalizeManagerMealSlots(slots({
      breakfast: { meal: false, rice: true, riceCount: 1 },
    })),
    { statusCode: 400 }
  );
  assert.throws(
    () => normalizeManagerMealSlots(slots({
      breakfast: { meal: true, rice: true, riceCount: 0 },
    })),
    { statusCode: 400 }
  );
});

test("validates guest quantities independently and requires meals for guest rice", () => {
  assert.deepEqual(normalizeManagerGuestQuantities({ mealCount: 0, riceCount: 0 }), {
    guestMealCount: 0,
    guestRiceCount: 0,
  });
  assert.deepEqual(normalizeManagerGuestQuantities({ mealCount: 2, riceCount: 4 / 3 }), {
    guestMealCount: 2,
    guestRiceCount: 1.3333,
  });
  assert.throws(
    () => normalizeManagerGuestQuantities({ mealCount: 0, riceCount: 1 }),
    { statusCode: 400 }
  );
  assert.throws(
    () => normalizeManagerGuestQuantities({ mealCount: 6, riceCount: 0 }),
    { statusCode: 400 }
  );
});

test("daily records show verified, partial, and missing slot states with totals", () => {
  const view = buildManagerDailyMealRecordsView({
    date: today,
    members: [
      { _id: "missing", memberId: "A-02", name: "Missing", block: "A", room: "10", profileImage: "/uploads/member.jpg" },
      { _id: "partial", memberId: "A-01", name: "Partial", block: "A", room: "2" },
    ],
    records: [{
      user: "partial",
      guestMealCount: 2,
      guestRiceCount: 0.5,
      breakfast: { status: "verified", mealCount: 1, riceCount: 1.5 },
      lunch: { status: "not_recorded", mealCount: 0, riceCount: 0 },
      dinner: { status: "verified", mealCount: 0, riceCount: 0 },
    }],
  });

  assert.deepEqual(view.members.map((member) => member.memberId), ["A-01", "A-02"]);
  assert.equal(view.members[0].status, "partial");
  assert.deepEqual(view.members[0].totals, { meals: 3, rice: 2 });
  assert.equal(view.members[0].guestMealCount, 2);
  assert.equal(view.members[0].hasRecord, true);
  assert.equal(view.members[0].slots.lunch.status, "not_recorded");
  assert.equal(view.members[1].status, "not_recorded");
  assert.equal(view.members[1].hasRecord, false);
  assert.equal(view.members[1].profileImage, "/uploads/member.jpg");
  assert.equal(view.members[1].totals.meals, null);
});

test("saved zero guest values stay distinct from absent guest values and missing records", () => {
  const view = buildManagerDailyMealRecordsView({
    date: today,
    members: [
      { _id: "zero", memberId: "A-01", name: "Zero", block: "A", room: "1" },
      { _id: "missing", memberId: "A-02", name: "Missing", block: "A", room: "2" },
    ],
    records: [{
      user: "zero",
      guestMealCount: 0,
      guestRiceCount: 0,
      breakfast: { status: "verified", mealCount: 0, riceCount: 0 },
      lunch: { status: "verified", mealCount: 0, riceCount: 0 },
      dinner: { status: "verified", mealCount: 0, riceCount: 0 },
    }],
  });
  const zero = view.members.find((member) => member.memberId === "A-01");
  const missing = view.members.find((member) => member.memberId === "A-02");
  assert.equal(zero.hasRecord, true);
  assert.deepEqual(zero.totals, { meals: 0, rice: 0 });
  assert.equal(zero.guestMealCount, 0);
  assert.equal(missing.hasRecord, false);
  assert.deepEqual(missing.totals, { meals: null, rice: null });
  assert.equal(missing.guestMealCount, null);
});

test("manager can create, edit, and retrieve one persistent member/day record", async () => {
  const { UserModel, MealRecordModel, records } = makeModels([{
    user: "user-b",
    date: today,
    block: "B",
    isDemo: false,
    status: "partial",
    breakfast: { status: "verified", mealCount: 1, riceCount: 0.5 },
    lunch: { status: "not_recorded", mealCount: 0, riceCount: 0 },
    dinner: { status: "not_recorded", mealCount: 0, riceCount: 0 },
  }]);
  const account = { isDemo: false };
  const readArgs = { account, date: today, now, UserModel, MealRecordModel };

  const defaultDay = await getManagerDailyMealRecordsData({
    account,
    now,
    UserModel,
    MealRecordModel,
  });
  assert.equal(defaultDay.date, today);

  const initial = await getManagerDailyMealRecordsData(readArgs);
  assert.equal(initial.members.length, 2);
  assert.equal(initial.members[0].totals.meals, null);
  assert.equal(initial.members[1].totals.rice, 0.5);

  const firstSave = await saveManagerDailyMealRecordData({
    ...readArgs,
    memberId: "A-01",
    slots: slots({
      dinner: { meal: true, rice: true, riceCount: 4 / 3 },
    }),
    guest: { mealCount: 2, riceCount: 0.5 },
  });
  assert.deepEqual(firstSave.totals, { meals: 4, rice: 2.8333 });
  assert.equal(records.size, 2);

  const guestUpdate = await saveManagerDailyMealRecordData({
    ...readArgs,
    memberId: "A-01",
    guest: { mealCount: 3, riceCount: 0.75 },
  });
  assert.deepEqual(guestUpdate.totals, { meals: 5, rice: 3.0833 });
  assert.equal(guestUpdate.slots.breakfast.mealCount, 1);
  assert.equal(records.size, 2);

  const updated = await saveManagerDailyMealRecordData({
    ...readArgs,
    memberId: "A-01",
    slots: slots({
      breakfast: { meal: false, rice: false, riceCount: 1 },
      dinner: { meal: true, rice: true, riceCount: 2 },
    }),
  });
  assert.deepEqual(updated.totals, { meals: 4, rice: 2.75 });
  assert.equal(records.size, 2);

  const reloaded = await getManagerDailyMealRecordsData(readArgs);
  const memberA = reloaded.members.find((member) => member.memberId === "A-01");
  const memberB = reloaded.members.find((member) => member.memberId === "B-01");
  assert.equal(memberA.status, "verified");
  assert.deepEqual(memberA.totals, { meals: 4, rice: 2.75 });
  assert.equal(memberA.guestMealCount, 3);
  assert.equal(memberA.guestRiceCount, 0.75);
  assert.equal(memberA.slots.breakfast.mealCount, 0);
  assert.equal(memberA.slots.dinner.riceCount, 2);
  assert.equal(memberB.status, "partial");
  assert.deepEqual(memberB.totals, { meals: 1, rice: 0.5 });

  const monthly = await getManagerMealRecordsData({
    account,
    monthKey: "2026-12",
    now,
    UserModel,
    MealRecordModel,
  });
  assert.deepEqual(monthly.summary.overall, {
    totalMeals: 5,
    totalRice: 3.25,
    guestMeals: 3,
    guestRice: 0.75,
    verifiedSlotCount: 4,
  });
});

test("manager daily read and write endpoints reject non-manager accounts", async () => {
  const req = { account: { role: "member" }, query: {}, body: {} };
  const readResponse = mockResponse();
  const writeResponse = mockResponse();

  await getManagerDailyMealRecords(req, readResponse);
  await saveManagerDailyMealRecord(req, writeResponse);

  assert.equal(readResponse.statusCode, 403);
  assert.equal(writeResponse.statusCode, 403);
});
