import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../models/User.js";

import {
  getAvailableMealSlots,
  createDefaultWeeklyMeals,
  createDefaultWeeklyRice,
  getMealBusinessDate,
  getNextThreeMealSlots,
  getWeekdayId,
  getWeeklySettingsForDate,
  normalizeGuestRequestValues,
  normalizeRequestValues,
  normalizeWeeklyMeals,
  normalizeWeeklyRice,
} from "./mealSetup.js";
import {
  confirmMealCheckIn,
  getAuthorizedBlocks,
  getMealCheckInDetails,
  getPendingMealCheckIns,
  syncMealCheckInsForDate,
  updateMealCheckIn,
} from "../services/mealCheckInService.js";
import {
  getDailyMealRequest,
  getMemberGuestMealRequests,
  updateDailyMealRequest,
} from "../services/mealRequestService.js";

test("meal setup uses the Saturday-through-Friday weekday order", () => {
  assert.deepEqual(
    [
      "2025-03-01",
      "2025-03-02",
      "2025-03-03",
      "2025-03-04",
      "2025-03-05",
      "2025-03-06",
      "2025-03-07",
    ].map(getWeekdayId),
    ["saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday"]
  );
});

test("new weekly preferences default every meal on and rice quantity to one", () => {
  const meals = createDefaultWeeklyMeals();
  const rice = createDefaultWeeklyRice();

  assert.deepEqual(meals.map(({ day }) => day), [
    "saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday",
  ]);
  assert.ok(meals.every(({ breakfast, lunch, dinner }) => breakfast && lunch && dinner));
  assert.ok(rice.every(({ breakfast, lunch, dinner }) => (
    breakfast === 1 && lunch === 1 && dinner === 1
  )));

  const savedOffPreference = normalizeWeeklyMeals(meals.map((row, index) => (
    index === 0 ? { ...row, breakfast: false } : row
  )));
  assert.equal(savedOffPreference[0].breakfast, false);

  const member = new User({
    memberId: "A-NEW",
    name: "New Member",
    block: "A",
    room: "1",
    monthlyRent: 0,
    joinedAt: new Date("2025-03-01T00:00:00Z"),
  });
  assert.ok(member.weeklyMealSetup.every((row) => row.breakfast && row.lunch && row.dinner));
  assert.ok(member.weeklyRiceSetup.every((row) => (
    row.breakfast === 1 && row.lunch === 1 && row.dinner === 1
  )));
  const savedPreferences = new User({
    memberId: "A-SAVED",
    name: "Existing Member",
    block: "A",
    room: "2",
    monthlyRent: 0,
    joinedAt: new Date("2025-03-01T00:00:00Z"),
    weeklyMealSetup: meals.map((row) => ({ ...row, breakfast: false })),
    weeklyRiceSetup: rice.map((row) => ({ ...row, dinner: 0 })),
  });
  assert.ok(savedPreferences.weeklyMealSetup.every((row) => !row.breakfast));
  assert.ok(savedPreferences.weeklyRiceSetup.every((row) => row.dinner === 0));
});

test("daily requests use new defaults when a member has no saved weekly setup", async () => {
  const member = {
    _id: "member-new",
    status: "active",
    block: "A",
    weeklyMealSetup: [],
    weeklyRiceSetup: [],
  };
  const UserModel = {
    findOne: async () => member,
  };
  const MealRequestModel = {
    findOneAndUpdate: async (_filter, update) => update.$setOnInsert,
  };

  const request = await getDailyMealRequest({
    account: { user: { _id: member._id }, isDemo: false },
    date: "2025-03-01",
    now: new Date("2025-03-01T01:00:00Z"),
    UserModel,
    MealRequestModel,
  });

  assert.deepEqual(request.slots.breakfast, { mealCount: 1, riceCount: 1, source: "weekly" });
  assert.deepEqual(request.slots.lunch, { mealCount: 1, riceCount: 1, source: "weekly" });
  assert.deepEqual(request.slots.dinner, { mealCount: 1, riceCount: 1, source: "weekly" });
});

test("members cannot edit a meal after its manager check-in has been queued", async () => {
  const member = {
    _id: "member-a",
    status: "active",
    block: "A",
    weeklyMealSetup: createDefaultWeeklyMeals(),
    weeklyRiceSetup: createDefaultWeeklyRice(),
  };
  const makeQuery = (result) => ({
    select() { return this; },
    lean: async () => result,
  });
  const UserModel = { findOne: async () => member };
  const CheckInModel = {
    find: () => makeQuery([{
      date: "2025-03-01",
      mealSlot: "breakfast",
      status: "pending",
    }]),
  };
  const RecordModel = { find: () => makeQuery([]) };
  const MealRequestModel = {
    findOneAndUpdate() {
      assert.fail("A queued meal must be rejected before creating or updating a request.");
    },
  };

  await assert.rejects(
    updateDailyMealRequest({
      account: { user: { _id: member._id }, isDemo: false },
      date: "2025-03-01",
      slots: { breakfast: { mealCount: 0, riceCount: 0 } },
      now: new Date("2025-03-01T01:00:00Z"),
      UserModel,
      MealRequestModel,
      CheckInModel,
      RecordModel,
    }),
    (error) => error.statusCode === 409 && /check-in/.test(error.message)
  );
});

test("guest requests are listed with lock state and exclude already confirmed slots", async () => {
  const member = { _id: "member-guest", status: "active", block: "A" };
  const requests = [{
    date: "2025-03-02",
    breakfastGuest: { mealCount: 2, riceCount: 1.5 },
    dinnerGuest: { mealCount: 1, riceCount: 1 },
  }, {
    date: "2025-03-03",
    lunchGuest: { mealCount: 1, riceCount: 1 },
  }];
  const query = (value) => ({
    select() { return this; },
    sort() { return this; },
    lean: async () => value,
  });
  const UserModel = { findOne: async () => member };
  const MealRequestModel = {
    find(filter) {
      assert.equal(filter.user, member._id);
      assert.deepEqual(filter.date, { $gte: "2025-03-01" });
      return query(requests);
    },
  };
  const CheckInModel = {
    find() {
      return query([{
        date: "2025-03-02",
        mealSlot: "breakfast",
        status: "pending",
      }]);
    },
  };
  const RecordModel = {
    find() {
      return query([{
        date: "2025-03-03",
        lunch: { status: "verified" },
      }]);
    },
  };

  const guestRequests = await getMemberGuestMealRequests({
    account: { user: { _id: member._id }, isDemo: false },
    now: new Date("2025-03-01T02:00:00Z"),
    UserModel,
    MealRequestModel,
    CheckInModel,
    RecordModel,
  });

  assert.deepEqual(guestRequests, [{
    date: "2025-03-02",
    mealSlot: "breakfast",
    mealCount: 2,
    riceCount: 1.5,
    status: "locked",
    editable: false,
  }, {
    date: "2025-03-02",
    mealSlot: "dinner",
    mealCount: 1,
    riceCount: 1,
    status: "pending",
    editable: true,
  }]);
});

test("members cannot edit guest meals after manager check-in is queued", async () => {
  const member = {
    _id: "member-guest",
    status: "active",
    block: "A",
    weeklyMealSetup: createDefaultWeeklyMeals(),
    weeklyRiceSetup: createDefaultWeeklyRice(),
  };
  const query = (result) => ({
    select() { return this; },
    lean: async () => result,
  });
  const UserModel = { findOne: async () => member };
  const CheckInModel = {
    find: () => query([{
      date: "2025-03-02",
      mealSlot: "breakfast",
      status: "pending",
    }]),
  };
  const RecordModel = { find: () => query([]) };
  const MealRequestModel = {
    findOneAndUpdate() {
      assert.fail("A queued guest meal must be rejected before creating or updating a request.");
    },
  };

  await assert.rejects(
    updateDailyMealRequest({
      account: { user: { _id: member._id }, isDemo: false },
      date: "2025-03-02",
      guests: { breakfast: { mealCount: 0, riceCount: 0 } },
      now: new Date("2025-03-01T01:00:00Z"),
      UserModel,
      MealRequestModel,
      CheckInModel,
      RecordModel,
    }),
    (error) => error.statusCode === 409 && /check-in/.test(error.message)
  );
});

test("meal setup applies the configured weekly meal and rice values", () => {
  const meals = normalizeWeeklyMeals([
    { day: "saturday", breakfast: true, lunch: false, dinner: true },
    ...["sunday", "monday", "tuesday", "wednesday", "thursday", "friday"]
      .map((day) => ({ day, breakfast: false, lunch: false, dinner: false })),
  ]);
  const rice = normalizeWeeklyRice([
    { day: "saturday", breakfast: 1.3333, lunch: 0.5, dinner: 0 },
    ...["sunday", "monday", "tuesday", "wednesday", "thursday", "friday"]
      .map((day) => ({ day, breakfast: 0, lunch: 0, dinner: 0 })),
  ]);

  assert.deepEqual(getWeeklySettingsForDate("2025-03-01", meals, rice), {
    breakfast: { mealCount: 1, riceCount: 1.3333, source: "weekly" },
    lunch: { mealCount: 0, riceCount: 0, source: "weekly" },
    dinner: { mealCount: 1, riceCount: 0, source: "weekly" },
  });
  assert.throws(() => normalizeWeeklyRice(rice.map((row, index) => (
    index === 0 ? { ...row, breakfast: -1 } : row
  ))), /rice quantity/);
});

test("meal check-ins become available at the Dhaka schedule boundaries", () => {
  assert.deepEqual(getAvailableMealSlots(new Date("2025-03-01T02:29:00Z")), []);
  assert.deepEqual(getAvailableMealSlots(new Date("2025-03-01T02:30:00Z")), ["breakfast"]);
  assert.deepEqual(getAvailableMealSlots(new Date("2025-03-01T06:30:00Z")), ["breakfast", "lunch"]);
  assert.deepEqual(
    getAvailableMealSlots(new Date("2025-03-01T12:00:00Z")),
    ["breakfast", "lunch", "dinner"]
  );
  assert.equal(getMealBusinessDate(new Date("2025-02-28T18:30:00Z")), "2025-03-01");
});

test("upcoming request window follows the next three unqueued schedule slots", () => {
  assert.deepEqual(getNextThreeMealSlots(new Date("2025-03-01T01:00:00Z")), [
    { date: "2025-03-01", mealSlot: "breakfast" },
    { date: "2025-03-01", mealSlot: "lunch" },
    { date: "2025-03-01", mealSlot: "dinner" },
  ]);
  assert.deepEqual(getNextThreeMealSlots(new Date("2025-03-01T02:30:00Z")), [
    { date: "2025-03-01", mealSlot: "lunch" },
    { date: "2025-03-01", mealSlot: "dinner" },
    { date: "2025-03-02", mealSlot: "breakfast" },
  ]);
});

test("scheduled check-ins derive expectations from effective member meal availability", async () => {
  const createUser = ({
    id,
    breakfast = true,
    rice = 1,
    mealPause = { active: false, startDate: null, resumeFrom: null },
  }) => ({
    _id: id,
    memberId: id,
    name: id,
    block: "A",
    room: id,
    weeklyMealSetup: [{
      day: "saturday",
      breakfast,
      lunch: false,
      dinner: false,
    }],
    weeklyRiceSetup: [{
      day: "saturday",
      breakfast: rice,
      lunch: 0,
      dinner: 0,
    }],
    mealPause,
  });
  const users = [
    createUser({ id: "member-on", rice: 1 }),
    createUser({ id: "member-manual-off", rice: 1 }),
    createUser({ id: "member-weekly-off", breakfast: false, rice: 1 }),
    createUser({
      id: "member-paused",
      rice: 1,
      mealPause: { active: true, startDate: "2025-03-01", resumeFrom: null },
    }),
    createUser({ id: "member-no-request", rice: 0.75 }),
  ];
  const manualRequests = new Map([["member-manual-off", {
    user: "member-manual-off",
    createdAt: new Date("2025-03-01T00:01:00Z"),
    breakfast: { mealCount: 0, riceCount: 0, source: "manual" },
    breakfastGuest: { mealCount: 0, riceCount: 0 },
  }]]);
  const ensureRequest = async ({ user, date }) => {
    const manualRequest = manualRequests.get(String(user._id));
    if (manualRequest) return manualRequest;
    const weekday = getWeekdayId(date);
    const weeklyMeal = user.weeklyMealSetup.find((row) => row.day === weekday);
    const weeklyRice = user.weeklyRiceSetup.find((row) => row.day === weekday);
    const mealOn = weeklyMeal?.breakfast === true &&
      !(user.mealPause?.active && user.mealPause.startDate <= date);
    return {
      user: user._id,
      createdAt: new Date("2025-03-01T00:02:00Z"),
      breakfast: {
        mealCount: mealOn ? 1 : 0,
        riceCount: mealOn ? Number(weeklyRice?.breakfast || 0) : 0,
      },
      breakfastGuest: { mealCount: 0, riceCount: 0 },
      lunch: { mealCount: 0, riceCount: 0 },
      lunchGuest: { mealCount: 0, riceCount: 0 },
    };
  };
  const manualOnRequest = {
    user: "member-on",
    createdAt: new Date("2025-03-01T00:00:00Z"),
    breakfast: { mealCount: 1, riceCount: 1 },
    breakfastGuest: { mealCount: 1, riceCount: 4 / 3 },
  };
  manualRequests.set("member-on", manualOnRequest);
  const checkIns = [];
  const query = (value) => ({
    select() { return this; },
    lean: async () => value,
    session() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  });
  class CheckIn {
    constructor(values) {
      Object.assign(this, values);
      this._id = `${values.mealSlot}-${values.block}`;
      this.updatedAt = new Date();
    }

    async save() {
      checkIns.push(this);
      return this;
    }

    static findOne(filter) {
      return Promise.resolve(checkIns.find((item) => (
        item.date === filter.date &&
        item.mealSlot === filter.mealSlot &&
        item.block === filter.block &&
        item.isDemo === filter.isDemo
      )) || null);
    }

    static async findById(id) {
      return checkIns.find((item) => item._id === id);
    }

    static async updateOne(filter, update) {
      const current = checkIns.find((item) => item._id === filter._id);
      if (!current) return { matchedCount: 0 };
      Object.assign(current, update.$set);
      current.updatedAt = new Date();
      return { matchedCount: 1 };
    }

    static find(filter) {
      return {
        sort() { return this; },
        lean: async () => checkIns.filter((item) => (
          item.status === filter.status &&
          filter.block.$in.includes(item.block) &&
          item.isDemo === filter.isDemo
        )),
      };
    }
  }
  const UserModel = {
    find(filter) {
      assert.deepEqual(filter, { status: "active", isDemo: false });
      return {
        select(fields) {
          this.selectedFields = new Set(["_id", ...fields.split(/\s+/)]);
          return this;
        },
        lean: async function () {
          return users.map((user) => Object.fromEntries(
            [...this.selectedFields]
              .filter((field) => Object.hasOwn(user, field))
              .map((field) => [field, user[field]])
          ));
        },
      };
    },
  };
  const RecordModel = {
    find: () => query([]),
  };

  await syncMealCheckInsForDate({
    date: "2025-03-01",
    now: new Date("2025-03-01T02:30:00Z"),
    isDemo: false,
    UserModel,
    RequestModel: {},
    RecordModel,
    CheckInModel: CheckIn,
    EnsureRequest: ensureRequest,
  });

  const breakfast = checkIns.filter((item) => item.mealSlot === "breakfast");
  assert.equal(breakfast.length, 2);
  assert.deepEqual(breakfast.map((item) => item.block), ["A", "B"]);
  const blockA = breakfast.find((item) => item.block === "A");
  assert.equal(blockA.entries.length, 5);
  assert.deepEqual(blockA.entries[0].expected, {
    mealCount: 1,
    riceCount: 1,
    guestMealCount: 1,
    guestRiceCount: 4 / 3,
  });
  assert.deepEqual(blockA.entries[0].actual, {
    mealCount: 1,
    riceCount: 1,
    guestMealCount: 1,
    guestRiceCount: 4 / 3,
  });
  const noRequestEntry = blockA.entries.find((entry) => entry.memberId === "member-no-request");
  assert.deepEqual(noRequestEntry.expected, {
    mealCount: 1,
    riceCount: 0.75,
    guestMealCount: 0,
    guestRiceCount: 0,
  });
  const mealOffEntries = blockA.entries.filter((entry) => (
    ["member-manual-off", "member-weekly-off", "member-paused"].includes(entry.memberId)
  ));
  assert.equal(mealOffEntries.length, 3);
  for (const entry of mealOffEntries) {
    assert.deepEqual(entry.expected, {
      mealCount: 0,
      riceCount: 0,
      guestMealCount: 0,
      guestRiceCount: 0,
    });
    assert.deepEqual(entry.actual, {
      mealCount: 0,
      riceCount: 0,
      guestMealCount: 0,
      guestRiceCount: 0,
    });
  }
  assert.deepEqual(breakfast.find((item) => item.block === "B").entries, []);
  const pending = await getPendingMealCheckIns({
    account: { role: "manager", managedBlocks: ["A"], isDemo: false },
    now: new Date("2025-03-01T01:00:00Z"),
    CheckInModel: CheckIn,
  });
  const breakfastSummary = pending.find((item) => item.mealSlot === "breakfast");
  assert.equal(breakfastSummary.expectedTotals.meals, 2);
  assert.equal(breakfastSummary.expectedTotals.rice, 1.75);
  assert.equal(breakfastSummary.expectedTotals.guestMeals, 1);
  assert.equal(breakfastSummary.expectedTotals.guestRice, 4 / 3);

  await syncMealCheckInsForDate({
    date: "2025-03-01",
    now: new Date("2025-03-01T06:30:00Z"),
    isDemo: false,
    UserModel,
    RequestModel: {},
    RecordModel,
    CheckInModel: CheckIn,
    EnsureRequest: ensureRequest,
  });
  users.find((user) => user._id === "member-no-request")
    .weeklyMealSetup[0].breakfast = false;
  await syncMealCheckInsForDate({
    date: "2025-03-01",
    now: new Date("2025-03-01T06:30:00Z"),
    isDemo: false,
    UserModel,
    RequestModel: {},
    RecordModel,
    CheckInModel: CheckIn,
    EnsureRequest: ensureRequest,
  });
  assert.equal(checkIns.filter((item) => item.mealSlot === "breakfast" && item.status === "pending").length, 2);
  assert.equal(checkIns.filter((item) => item.mealSlot === "lunch" && item.status === "pending").length, 2);
  const refreshedBreakfast = checkIns.find((item) => item.mealSlot === "breakfast" && item.block === "A");
  assert.equal(refreshedBreakfast.entries.length, 5);
  assert.equal(
    refreshedBreakfast.entries.find((entry) => entry.memberId === "member-no-request").expected.mealCount,
    0
  );
  const refreshedPending = await getPendingMealCheckIns({
    account: { role: "manager", managedBlocks: ["A"], isDemo: false },
    now: new Date("2025-03-01T01:00:00Z"),
    CheckInModel: CheckIn,
  });
  const refreshedSummary = refreshedPending.find((item) => item.mealSlot === "breakfast");
  assert.equal(refreshedSummary.expectedTotals.meals, 1);
  assert.equal(refreshedSummary.expectedTotals.rice, 1);
});

test("meal request values reject rice without an ordered meal", () => {
  assert.throws(
    () => normalizeRequestValues({ mealCount: 0, riceCount: 1 }, "breakfast"),
    /cannot be requested without a meal/
  );
  assert.throws(
    () => normalizeGuestRequestValues({ mealCount: 0, riceCount: 1 }, "lunch"),
    /cannot be requested without guest meals/
  );
  assert.deepEqual(
    normalizeRequestValues({ mealCount: 1, riceCount: 1.333333 }, "dinner"),
    { mealCount: 1, riceCount: 1.3333, source: "manual" }
  );
});

test("manager check-in access is limited to assigned blocks", () => {
  assert.deepEqual(getAuthorizedBlocks({
    role: "manager",
    managedBlocks: ["A"],
    user: { block: "B" },
  }), ["A"]);
  assert.deepEqual(getAuthorizedBlocks({
    role: "manager",
    managedBlocks: ["A", "B"],
  }), ["A", "B"]);
  assert.deepEqual(getAuthorizedBlocks({
    role: "manager",
    managedBlocks: [],
    user: { block: "B" },
  }), ["B"]);
  assert.deepEqual(getAuthorizedBlocks({ role: "admin" }), ["A", "B"]);
  assert.throws(
    () => getAuthorizedBlocks({ role: "member", user: { block: "A" } }),
    (error) => error.statusCode === 403
  );
});

test("pending check-ins include zero-count meals for the manager's authorized block", async () => {
  const pending = [{
    _id: "breakfast-a",
    date: "2025-03-01",
    mealSlot: "breakfast",
    block: "A",
    status: "pending",
    entries: [{
      expected: { mealCount: 0, riceCount: 0, guestMealCount: 0, guestRiceCount: 0 },
      actual: { mealCount: 0, riceCount: 0, guestMealCount: 0, guestRiceCount: 0 },
    }],
  }, {
    _id: "breakfast-b",
    date: "2025-03-01",
    mealSlot: "breakfast",
    block: "B",
    status: "pending",
    entries: [],
  }];
  const CheckInModel = {
    find(filter) {
      assert.deepEqual(filter.block, { $in: ["A"] });
      return {
        sort() { return this; },
        lean: async () => pending.filter((checkIn) => checkIn.block === "A"),
      };
    },
  };

  const checkIns = await getPendingMealCheckIns({
    account: {
      role: "manager",
      managedBlocks: ["A"],
      isDemo: false,
    },
    now: new Date("2025-03-01T01:00:00Z"),
    CheckInModel,
  });

  assert.equal(checkIns.length, 1);
  assert.equal(checkIns[0].block, "A");
  assert.equal(checkIns[0].expectedTotals.meals, 0);
  assert.equal(checkIns[0].actualTotals.rice, 0);
});

test("check-in details include each member's existing profile image", async () => {
  const userId = new mongoose.Types.ObjectId();
  const checkInId = new mongoose.Types.ObjectId();
  const checkIn = {
    _id: checkInId,
    date: "2025-03-01",
    mealSlot: "breakfast",
    block: "A",
    status: "pending",
    entries: [{
      user: { _id: userId, profileImage: "/uploads/member.png" },
      memberId: "A-001",
      name: "Member A",
      room: "1",
      block: "A",
      expected: { mealCount: 1, riceCount: 1, guestMealCount: 0, guestRiceCount: 0 },
      actual: { mealCount: 1, riceCount: 1, guestMealCount: 0, guestRiceCount: 0 },
      actualLocked: false,
    }],
  };
  const CheckInModel = {
    findOne: async () => checkIn,
  };
  const UserModel = {
    find(filter) {
      assert.deepEqual(filter._id.$in, [userId]);
      return {
        select(fields) {
          assert.equal(fields, "_id profileImage");
          return this;
        },
        lean: async () => [{ _id: userId, profileImage: "/uploads/member.png" }],
      };
    },
  };

  const details = await getMealCheckInDetails({
    account: { role: "admin", isDemo: false },
    id: String(checkInId),
    CheckInModel,
    UserModel,
  });

  assert.equal(details.entries[0].profileImage, "/uploads/member.png");
  assert.equal(details.entries[0].userId, String(userId));
});

test("meal-off members can save and confirm actual consumption without changing expected values", async () => {
  const accountId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const checkInId = new mongoose.Types.ObjectId();
  const zeroValues = { mealCount: 0, riceCount: 0, guestMealCount: 0, guestRiceCount: 0 };
  const checkIn = {
    _id: checkInId,
    date: "2025-03-01",
    mealSlot: "breakfast",
    block: "A",
    isDemo: false,
    status: "pending",
    updatedAt: new Date("2025-03-01T03:00:00Z"),
    entries: [{
      user: userId,
      memberId: "A-001",
      name: "Meal-off member",
      room: "1",
      block: "A",
      expected: { ...zeroValues },
      actual: { ...zeroValues },
      managerModified: false,
      actualLocked: false,
    }],
    async save() {
      this.status = "confirmed";
    },
  };
  const query = (value) => ({
    session() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  });
  const CheckInModel = {
    findOne: () => query(checkIn),
    find: () => ({ lean: async () => [] }),
    updateOne: async (_filter, update) => {
      checkIn.entries = update.$set.entries;
      return { modifiedCount: 1 };
    },
  };
  const UserModel = {
    find(filter) {
      assert.deepEqual(filter._id.$in, [userId]);
      return {
        select() { return this; },
        lean: async () => [{ _id: userId, profileImage: "" }],
      };
    },
  };
  const account = {
    _id: accountId,
    role: "manager",
    managedBlocks: ["A"],
    isDemo: false,
  };
  const actual = { mealCount: 1, riceCount: 0.75, guestMealCount: 0, guestRiceCount: 0 };
  const saved = await updateMealCheckIn({
    account,
    id: String(checkInId),
    entries: [{ userId: String(userId), actual }],
    updatedAt: checkIn.updatedAt.toISOString(),
    CheckInModel,
    RecordModel: { find: () => ({ lean: async () => [] }) },
    UserModel,
  });

  assert.deepEqual(saved.entries[0].expected, zeroValues);
  assert.deepEqual(saved.entries[0].actual, actual);
  assert.equal(saved.entries[0].managerModified, true);

  const records = [];
  class Record {
    constructor(values) {
      Object.assign(this, values);
      this._id = new mongoose.Types.ObjectId();
      for (const slot of ["breakfast", "lunch", "dinner"]) {
        this[slot] = { status: "not_recorded", mealCount: 0, riceCount: 0 };
      }
    }

    async save() {
      records.push(this);
      return this;
    }

    toObject() {
      return {
        _id: this._id,
        user: this.user,
        date: this.date,
        block: this.block,
        breakfast: { ...this.breakfast },
        lunch: { ...this.lunch },
        dinner: { ...this.dinner },
        guestMealCount: this.guestMealCount,
        guestRiceCount: this.guestRiceCount,
        status: this.status,
        isDemo: this.isDemo,
      };
    }

    static findOne() {
      return query(null);
    }
  }
  const audits = [];
  const AuditModel = {
    async create(items) { audits.push(...items); },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  const confirmed = await confirmMealCheckIn({
    account,
    id: String(checkInId),
    CheckInModel,
    RecordModel: Record,
    AuditModel,
    startSession,
  });

  assert.equal(confirmed.status, "confirmed");
  assert.equal(records.length, 1);
  assert.deepEqual(records[0].breakfast, {
    status: "verified",
    mealCount: 1,
    riceCount: 0.75,
  });
  assert.deepEqual(checkIn.entries[0].expected, zeroValues);
  assert.equal(audits.length, 1);
});

test("confirming a zero-count check-in records a valid zero once and is idempotent", async () => {
  const accountId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const checkInId = new mongoose.Types.ObjectId();
  const checkIn = {
    _id: checkInId,
    date: "2025-03-01",
    mealSlot: "breakfast",
    block: "A",
    isDemo: false,
    status: "pending",
    entries: [{
      user: userId,
      memberId: "A-001",
      block: "A",
      actualLocked: false,
      actual: {
        mealCount: 0,
        riceCount: 0,
        guestMealCount: 0,
        guestRiceCount: 0,
      },
    }],
    async save() {},
  };
  const records = [];
  const audits = [];
  const fakeQuery = (value) => ({
    session() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  });
  class Record {
    constructor(values) {
      Object.assign(this, values);
      this._id = new mongoose.Types.ObjectId();
      for (const slot of ["breakfast", "lunch", "dinner"]) {
        this[slot] = { status: "not_recorded", mealCount: 0, riceCount: 0 };
      }
    }

    async save() {
      records.push(this);
      return this;
    }

    toObject() {
      return {
        _id: this._id,
        user: this.user,
        date: this.date,
        block: this.block,
        breakfast: { ...this.breakfast },
        lunch: { ...this.lunch },
        dinner: { ...this.dinner },
        guestMealCount: this.guestMealCount,
        guestRiceCount: this.guestRiceCount,
        status: this.status,
        isDemo: this.isDemo,
      };
    }

    static findOne() {
      return fakeQuery(null);
    }
  }
  const CheckInModel = {
    findOne: () => fakeQuery(checkIn),
  };
  const AuditModel = {
    async create(items) {
      audits.push(...items);
    },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });

  const account = {
    _id: accountId,
    role: "manager",
    managedBlocks: ["A"],
    isDemo: false,
  };
  const first = await confirmMealCheckIn({
    account,
    id: String(checkInId),
    CheckInModel,
    RecordModel: Record,
    AuditModel,
    startSession,
  });
  const second = await confirmMealCheckIn({
    account,
    id: String(checkInId),
    CheckInModel,
    RecordModel: Record,
    AuditModel,
    startSession,
  });

  assert.equal(first.status, "confirmed");
  assert.equal(second.status, "confirmed");
  assert.equal(records.length, 1);
  assert.deepEqual(records[0].breakfast, { status: "verified", mealCount: 0, riceCount: 0 });
  assert.equal(records[0].status, "partial");
  assert.equal(audits.length, 1);
});
