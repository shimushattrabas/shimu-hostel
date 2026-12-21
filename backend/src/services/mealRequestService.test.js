import assert from "node:assert/strict";
import test from "node:test";

import {
  ensureDailyRequest,
  saveMealPause,
  updateDailyMealRequest,
} from "./mealRequestService.js";
import { syncMealCheckInsForDate } from "./mealCheckInService.js";
import { createDefaultWeeklyMeals, createDefaultWeeklyRice } from "../utils/mealSetup.js";

const NOW = new Date("2026-12-21T12:08:00.000Z");
const MORNING_NOW = new Date("2026-12-21T03:00:00.000Z");
const USER_ID = "00000000000000000000000a";

const makeMealModels = ({ pause }) => {
  const requests = new Map();
  const user = {
    _id: USER_ID,
    block: "A",
    status: "active",
    weeklyMealSetup: createDefaultWeeklyMeals(),
    weeklyRiceSetup: createDefaultWeeklyRice(),
    mealPause: pause,
    async save() {},
  };
  user.weeklyRiceSetup = user.weeklyRiceSetup.map((row) => ({
    ...row,
    breakfast: 0.5,
    lunch: 1,
    dinner: 1.5,
  }));
  const UserModel = {
    async findOne() { return user; },
    find() {
      return {
        select() { return this; },
        async lean() { return [user]; },
      };
    },
  };
  const MealRequestModel = {
    async findOneAndUpdate(filter, update) {
      const key = `${filter.user}:${filter.date}`;
      if (!requests.has(key)) {
        requests.set(key, {
          _id: key,
          ...update.$setOnInsert,
          async save() { requests.set(key, this); },
        });
      }
      return requests.get(key);
    },
    async findById(id) {
      return [...requests.values()].find((request) => request._id === id);
    },
  };
  return { user, requests, UserModel, MealRequestModel };
};

const account = { user: { _id: USER_ID }, isDemo: false };

test("turning meals ON resumes weekly meal and rice settings from the selected slot", async () => {
  const models = makeMealModels({
    pause: { active: true, startDate: "2026-12-20", resumeFrom: null },
  });
  const result = await saveMealPause({
    account,
    action: "on",
    date: "2026-12-22",
    now: NOW,
    UserModel: models.UserModel,
    MealRequestModel: models.MealRequestModel,
  });

  assert.deepEqual(result, {
    active: false,
    startDate: "2026-12-20",
    startMealSlot: "breakfast",
    resumeFrom: "2026-12-22",
    resumeFromMealSlot: "breakfast",
  });
  const resumedRequest = [...models.requests.values()].find((request) => request.date === "2026-12-22");
  assert.ok(resumedRequest);
  assert.deepEqual(
    ["breakfast", "lunch", "dinner"].map((slot) => [
      resumedRequest[slot].mealCount,
      resumedRequest[slot].riceCount,
    ]),
    [[1, 0.5], [1, 1], [1, 1.5]]
  );

  const checkIns = [];
  class CheckInModel {
    constructor(values) { Object.assign(this, values); }
    async save() {
      checkIns.push(this);
      return this;
    }
    static async findOne() { return null; }
  }
  const RecordModel = {
    find() {
      return { async lean() { return []; } };
    },
  };
  await syncMealCheckInsForDate({
    date: "2026-12-22",
    now: new Date("2026-12-22T02:30:00.000Z"),
    isDemo: false,
    UserModel: models.UserModel,
    RequestModel: models.MealRequestModel,
    RecordModel,
    CheckInModel,
  });
  const breakfastCheckIn = checkIns.find((checkIn) => (
    checkIn.block === "A" && checkIn.mealSlot === "breakfast"
  ));
  assert.deepEqual(breakfastCheckIn.entries[0].expected, {
    mealCount: 1,
    riceCount: 0.5,
    guestMealCount: 0,
    guestRiceCount: 0,
  });
});

test("turning meals OFF still persists the pause and clears upcoming weekly requests", async () => {
  const models = makeMealModels({
    pause: { active: false, startDate: null, resumeFrom: null },
  });
  const result = await saveMealPause({
    account,
    action: "off",
    date: "2026-12-22",
    now: NOW,
    UserModel: models.UserModel,
    MealRequestModel: models.MealRequestModel,
  });

  assert.deepEqual(result, {
    active: true,
    startDate: "2026-12-22",
    startMealSlot: "breakfast",
    resumeFrom: null,
    resumeFromMealSlot: null,
  });
  const pausedRequest = [...models.requests.values()].find((request) => request.date === "2026-12-22");
  assert.ok(pausedRequest);
  assert.ok(
    pausedRequest.breakfast.mealCount === 0 &&
    pausedRequest.lunch.mealCount === 0 &&
    pausedRequest.dinner.mealCount === 0
  );
});

test("turning an individual OFF meal ON restores its saved weekly rice quantity", async () => {
  const models = makeMealModels({
    pause: { active: false, startDate: null, resumeFrom: null },
  });
  const request = await ensureDailyRequest({
    user: models.user,
    date: "2026-12-22",
    isDemo: false,
    MealRequestModel: models.MealRequestModel,
  });
  request.lunch = { mealCount: 0, riceCount: 0, source: "manual" };

  const emptyQuery = {
    select() { return this; },
    async lean() { return []; },
  };
  const result = await updateDailyMealRequest({
    account,
    date: "2026-12-22",
    slots: { lunch: { mealCount: 1, riceCount: 1 } },
    now: NOW,
    UserModel: models.UserModel,
    MealRequestModel: models.MealRequestModel,
    CheckInModel: { find() { return emptyQuery; } },
    RecordModel: { find() { return emptyQuery; } },
  });

  assert.deepEqual(result.slots.lunch, {
    mealCount: 1,
    riceCount: 1,
    source: "manual",
  });
  assert.deepEqual(result.slots.breakfast, {
    mealCount: 1,
    riceCount: 0.5,
    source: "weekly",
  });
  assert.deepEqual(result.slots.dinner, {
    mealCount: 1,
    riceCount: 1.5,
    source: "weekly",
  });
});

test("global resume starts at the selected meal and preserves earlier slots", async () => {
  const models = makeMealModels({
    pause: {
      active: true,
      startDate: "2026-12-20",
      startMealSlot: "breakfast",
      resumeFrom: null,
      resumeFromMealSlot: null,
    },
  });
  const result = await saveMealPause({
    account,
    action: "on",
    date: "2026-12-21",
    mealSlot: "lunch",
    now: MORNING_NOW,
    UserModel: models.UserModel,
    MealRequestModel: models.MealRequestModel,
  });

  assert.equal(result.active, false);
  assert.equal(result.resumeFrom, "2026-12-21");
  assert.equal(result.resumeFromMealSlot, "lunch");
  const request = [...models.requests.values()].find((item) => item.date === "2026-12-21");
  assert.deepEqual(
    ["breakfast", "lunch", "dinner"].map((slot) => [
      request[slot].mealCount,
      request[slot].riceCount,
    ]),
    [[0, 0], [1, 1], [1, 1.5]]
  );
});

test("an inactive pause range routes a paused meal through global resume, not a per-slot edit", async () => {
  const models = makeMealModels({
    pause: {
      active: false,
      startDate: "2026-12-20",
      startMealSlot: "breakfast",
      resumeFrom: "2026-12-22",
      resumeFromMealSlot: "breakfast",
    },
  });
  const emptyQuery = {
    select() { return this; },
    async lean() { return []; },
  };

  await assert.rejects(
    updateDailyMealRequest({
      account,
      date: "2026-12-21",
      slots: { lunch: { mealCount: 1, riceCount: 1 } },
      now: MORNING_NOW,
      UserModel: models.UserModel,
      MealRequestModel: models.MealRequestModel,
      CheckInModel: { find() { return emptyQuery; } },
      RecordModel: { find() { return emptyQuery; } },
    }),
    { statusCode: 409 }
  );

  const result = await saveMealPause({
    account,
    action: "on",
    date: "2026-12-21",
    mealSlot: "lunch",
    now: MORNING_NOW,
    UserModel: models.UserModel,
    MealRequestModel: models.MealRequestModel,
  });
  assert.equal(result.resumeFrom, "2026-12-21");
  assert.equal(result.resumeFromMealSlot, "lunch");

  const request = [...models.requests.values()].find((item) => item.date === "2026-12-21");
  assert.deepEqual(
    ["breakfast", "lunch", "dinner"].map((slot) => request[slot].mealCount),
    [0, 1, 1]
  );
});
