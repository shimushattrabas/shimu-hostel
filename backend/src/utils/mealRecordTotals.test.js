import assert from "node:assert/strict";
import test from "node:test";

import {
  summarizePersonalMealRecord,
  summarizePersonalMealRecords,
} from "./mealRecordTotals.js";

test("personal totals use each verified MealRecord slot once and exclude guests", () => {
  const records = [
    {
      date: "2026-12-19",
      breakfast: { status: "verified", mealCount: 1, riceCount: 1 },
      lunch: { status: "verified", mealCount: 1, riceCount: 1 },
      dinner: { status: "not_recorded", mealCount: 0, riceCount: 0 },
      guestMealCount: 2,
      guestRiceCount: 2,
    },
  ];

  const oneRecord = summarizePersonalMealRecord(records[0]);
  assert.equal(oneRecord.verifiedSlotCount, 2);
  assert.deepEqual(oneRecord.totals, { meals: 2, rice: 2 });

  const month = summarizePersonalMealRecords(records, "2026-12-01", "2026-12-31");
  assert.equal(month.verifiedSlotCount, 2);
  assert.equal(month.meals, 2);
  assert.equal(month.rice, 2);
});

test("pending slots and duplicate record references do not add confirmed totals", () => {
  const record = {
    date: "2026-12-19",
    breakfast: { status: "not_recorded", mealCount: 0, riceCount: 0 },
    lunch: { status: "verified", mealCount: 0, riceCount: 0 },
    dinner: { status: "verified", mealCount: 1, riceCount: 1 },
  };

  const summary = summarizePersonalMealRecords([record, record], "2026-12-19", "2026-12-19");
  assert.equal(summary.verifiedSlotCount, 2);
  assert.equal(summary.meals, 1);
  assert.equal(summary.rice, 1);
});
