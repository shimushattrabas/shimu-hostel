import MealRecord from "../models/MealRecord.js";
import { MEAL_SLOTS, buildMonthRange, getMonthExpectedRange, summarizeMealMonth } from "./dashboardService.js";
import {
  getAppTimeZone,
  getDateKeyInTimeZone,
  getDaysInCalendarMonth,
  getWeekdayLabel,
  isValidMonthKey,
  monthLabel,
} from "../utils/date.js";

const normalizeSlot = (slot) => {
  const status = slot?.status === "verified" ? "verified" : "not_recorded";
  const mealCount = typeof slot?.mealCount === "number" ? slot.mealCount : 0;
  const riceCount = typeof slot?.riceCount === "number" ? slot.riceCount : 0;
  // Only verified slots carry actual counts for display; not_recorded means no verified record.
  return {
    status,
    mealCount: status === "verified" ? mealCount : null,
    riceCount: status === "verified" ? riceCount : null,
  };
};

const summarizeDay = (record) => {
  const slots = {
    breakfast: normalizeSlot(record?.breakfast),
    lunch: normalizeSlot(record?.lunch),
    dinner: normalizeSlot(record?.dinner),
  };
  const verifiedCount = MEAL_SLOTS.filter((name) => slots[name].status === "verified").length;
  const overallStatus = verifiedCount === MEAL_SLOTS.length
    ? "verified"
    : verifiedCount > 0
      ? "partial"
      : "not_recorded";

  return { slots, verifiedCount, overallStatus };
};

export const getMemberTodayMealData = async ({ account, now = new Date() }) => {
  const user = account?.user;
  if (!user) {
    const error = new Error("Authenticated account has no linked member profile");
    error.statusCode = 403;
    throw error;
  }

  const isDemo = Boolean(account.isDemo);
  const timeZone = getAppTimeZone(); // Asia/Dhaka (project business timezone)
  const todayKey = getDateKeyInTimeZone(now, timeZone);

  const record = await MealRecord.findOne({
    user: user._id,
    isDemo,
    date: todayKey,
  }).lean();

  // Derive status from verified slots only, matching the dashboard's slot-based
  // rule (verified = all slots, partial = some, not_recorded = none).
  const { slots, verifiedCount, overallStatus } = summarizeDay(record);

  const totals = {
    mealCount: verifiedCount === 0 ? null : MEAL_SLOTS.reduce((sum, name) => sum + (slots[name].mealCount || 0), 0),
    riceCount: verifiedCount === 0 ? null : MEAL_SLOTS.reduce((sum, name) => sum + (slots[name].riceCount || 0), 0),
  };

  return {
    meta: {
      timeZone,
      today: todayKey,
      isDemo,
    },
    profile: {
      memberId: user.memberId,
      name: user.name,
      block: user.block,
      room: user.room,
    },
    today: {
      date: todayKey,
      hasRecord: Boolean(record),
      overallStatus,
      slots,
      totals,
    },
  };
};

export const getMemberMealHistoryData = async ({ account, monthKey, now = new Date() }) => {
  const user = account?.user;
  if (!user) {
    const error = new Error("Authenticated account has no linked member profile");
    error.statusCode = 403;
    throw error;
  }

  if (!isValidMonthKey(monthKey)) {
    const error = new Error("Invalid month. Use YYYY-MM.");
    error.statusCode = 400;
    throw error;
  }

  const isDemo = Boolean(account.isDemo);
  const timeZone = getAppTimeZone(); // Asia/Dhaka (project business timezone)
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const currentMonthKey = todayKey.slice(0, 7);

  if (monthKey > currentMonthKey) {
    const error = new Error("Future months cannot be viewed.");
    error.statusCode = 400;
    throw error;
  }

  const { start, endExclusive } = buildMonthRange(monthKey);
  const records = await MealRecord.find({
    user: user._id,
    isDemo,
    date: { $gte: start, $lt: endExclusive },
  }).lean();

  const recordByDate = new Map(records.map((record) => [record.date, record]));
  const { start: expectedStart, end: expectedEnd } = getMonthExpectedRange({
    monthKey,
    currentMonthKey,
    todayKey,
  });

  const daysInMonth = getDaysInCalendarMonth(monthKey);
  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, "0")}`;
    const record = recordByDate.get(date) || null;
    const { slots, overallStatus } = summarizeDay(record);

    days.push({
      date,
      weekday: getWeekdayLabel(date),
      hasRecord: Boolean(record),
      isExpectedDate: date >= expectedStart && date <= expectedEnd,
      isFutureDate: date > todayKey,
      overallStatus,
      slots,
    });
  }

  // Reuse the dashboard's monthly aggregation instead of duplicating totals logic.
  const monthly = summarizeMealMonth({ monthKey, currentMonthKey, todayKey, mealRecords: records });
  const expectedDays = days.filter((day) => day.isExpectedDate);

  const summary = {
    verifiedMealCount: monthly.meals.value,
    verifiedRiceCount: monthly.rice.value,
    verifiedSlotCount: monthly.verifiedSlotCount,
    expectedDateCount: monthly.expectedDayCount,
    expectedSlotCount: monthly.expectedSlotCount,
    verifiedDateCount: expectedDays.filter((day) => day.overallStatus === "verified").length,
    partialDateCount: expectedDays.filter((day) => day.overallStatus === "partial").length,
    noRecordDateCount: expectedDays.filter((day) => !day.hasRecord).length,
    notRecordedDateCount: expectedDays.filter((day) => day.overallStatus === "not_recorded").length,
    recordedDateCount: expectedDays.filter((day) => day.hasRecord).length,
    status: monthly.meals.status,
  };

  return {
    meta: {
      timeZone,
      today: todayKey,
      currentMonth: currentMonthKey,
      selectedMonth: monthKey,
      isDemo,
    },
    profile: {
      memberId: user.memberId,
      name: user.name,
      block: user.block,
      room: user.room,
    },
    month: {
      monthKey,
      label: monthLabel(monthKey),
      summary,
      days,
    },
  };
};
