import assert from "node:assert/strict";
import test from "node:test";

import { buildManagerMealRecordsView } from "./managerMealRecords.js";

const member = (id, block, room) => ({
  _id: id,
  memberId: id,
  name: `Member ${id}`,
  block,
  room,
});

const verified = (mealCount, riceCount) => ({
  status: "verified",
  mealCount,
  riceCount,
});

test("builds the calendar's exact number of day columns", () => {
  const countDays = (monthKey, todayKey) => buildManagerMealRecordsView({
    members: [],
    records: [],
    monthKey,
    currentMonthKey: monthKey,
    todayKey,
    blockOrder: ["A", "B"],
  }).daysInMonth;

  assert.equal(countDays("2026-02", "2026-02-01"), 28);
  assert.equal(countDays("2028-02", "2028-02-01"), 29);
  assert.equal(countDays("2026-04", "2026-04-01"), 30);
  assert.equal(countDays("2026-12", "2026-12-01"), 31);
});

test("prioritizes the manager block and sorts rooms naturally", () => {
  const view = buildManagerMealRecordsView({
    members: [
      member("A10", "A", "10"),
      member("B11", "B", "11"),
      member("B2", "B", "2"),
    ],
    records: [],
    monthKey: "2026-12",
    currentMonthKey: "2026-12",
    todayKey: "2026-12-01",
    blockOrder: ["B", "A"],
  });

  assert.deepEqual(view.members.map((row) => row.memberId), ["B2", "B11", "A10"]);
});

test("distinguishes unrecorded slots from confirmed zero-meal days", () => {
  const view = buildManagerMealRecordsView({
    members: [member("partial", "A", "1"), member("zero", "A", "2")],
    records: [
      {
        user: "partial",
        date: "2026-12-01",
        guestMealCount: 2,
        guestRiceCount: 0.5,
        breakfast: verified(2, 1),
        lunch: verified(0, 0),
        dinner: { status: "not_recorded", mealCount: 0, riceCount: 0 },
      },
      {
        user: "zero",
        date: "2026-12-01",
        guestMealCount: 0,
        guestRiceCount: 0,
        breakfast: verified(0, 0),
        lunch: verified(0, 0),
        dinner: verified(0, 0),
      },
    ],
    monthKey: "2026-12",
    currentMonthKey: "2026-12",
    todayKey: "2026-12-02",
    blockOrder: ["A", "B"],
  });

  const partialDay = view.members.find((row) => row.memberId === "partial").days[0];
  const zeroDay = view.members.find((row) => row.memberId === "zero").days[0];

  assert.equal(partialDay.status, "partial");
  assert.equal(partialDay.hasMissingRecord, true);
  assert.equal(partialDay.meals, 2);
  assert.equal(partialDay.rice, 1);
  assert.equal(partialDay.guestMeals, 2);
  assert.equal(zeroDay.status, "verified");
  assert.equal(zeroDay.hasMissingRecord, false);
  assert.equal(zeroDay.meals, 0);
  assert.deepEqual(view.summary.overall, {
    totalMeals: 2,
    totalRice: 1,
    guestMeals: 2,
    guestRice: 0.5,
    verifiedSlotCount: 5,
  });
  assert.deepEqual(view.summary.blocks.A, {
    totalMeals: 2,
    totalRice: 1,
    guestMeals: 2,
    guestRice: 0.5,
    verifiedSlotCount: 5,
  });
  assert.deepEqual(view.summary.blocks.B, {
    totalMeals: null,
    totalRice: null,
    guestMeals: null,
    guestRice: null,
    verifiedSlotCount: 0,
  });
});

test("excludes dates after today from current-month totals and missing markers", () => {
  const view = buildManagerMealRecordsView({
    members: [member("A1", "A", "1")],
    records: [{
      user: "A1",
      date: "2026-12-03",
      breakfast: verified(4, 2),
      lunch: verified(0, 0),
      dinner: verified(0, 0),
    }],
    monthKey: "2026-12",
    currentMonthKey: "2026-12",
    todayKey: "2026-12-02",
    blockOrder: ["A", "B"],
  });

  assert.equal(view.members[0].days[2].isFutureDate, true);
  assert.equal(view.members[0].days[2].hasMissingRecord, false);
  assert.equal(view.members[0].days[2].meals, null);
  assert.deepEqual(view.summary.overall, {
    totalMeals: null,
    totalRice: null,
    guestMeals: null,
    guestRice: null,
    verifiedSlotCount: 0,
  });
});

test("keeps guest quantities separate from personal verified totals", () => {
  const view = buildManagerMealRecordsView({
    members: [member("A1", "A", "1"), member("B1", "B", "1")],
    records: [
      {
        user: "A1",
        date: "2026-12-01",
        guestMealCount: 2,
        guestRiceCount: 1,
        breakfast: verified(1, 0.5),
        lunch: verified(1, 0.5),
        dinner: verified(0, 0),
      },
      {
        user: "B1",
        date: "2026-12-01",
        guestMealCount: 1,
        guestRiceCount: 0.5,
        breakfast: verified(1, 1),
        lunch: verified(0, 0),
        dinner: verified(0, 0),
      },
    ],
    monthKey: "2026-12",
    currentMonthKey: "2026-12",
    todayKey: "2026-12-01",
    blockOrder: ["A", "B"],
  });
  assert.equal(view.members[0].days[0].meals, 2);
  assert.equal(view.members[0].days[0].rice, 1);
  assert.equal(view.members[0].days[0].guestMeals, 2);
  assert.equal(view.members[0].days[0].guestRice, 1);
  assert.deepEqual(view.members[0].totals, { totalMeals: 2, totalRice: 1 });
  assert.deepEqual(view.members[1].totals, { totalMeals: 1, totalRice: 1 });
  assert.deepEqual(view.summary.blocks.A, {
    totalMeals: 2,
    totalRice: 1,
    guestMeals: 2,
    guestRice: 1,
    verifiedSlotCount: 3,
  });
  assert.deepEqual(view.summary.overall, {
    totalMeals: 3,
    totalRice: 2,
    guestMeals: 3,
    guestRice: 1.5,
    verifiedSlotCount: 6,
  });
});
