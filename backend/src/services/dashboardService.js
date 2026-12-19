import MealRecord from "../models/MealRecord.js";
import DepositRecord from "../models/DepositRecord.js";
import {
  getDateKeyInTimeZone,
  getLastNMonthKeys,
  monthLabel,
  getAppTimeZone,
  getDaysInCalendarMonth,
} from "../utils/date.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner"];
const SLOTS_PER_DAY = MEAL_SLOTS.length;

export const isVerifiedSlot = (slot) => slot?.status === "verified";

const getExpectedDayCountForMonth = ({ monthKey, currentMonthKey, todayKey }) => {
  const daysInMonth = getDaysInCalendarMonth(monthKey);

  // Completed months: full calendar month.
  if (monthKey < currentMonthKey) return daysInMonth;

  // Current month: day 1 through today's date in the provisional business timezone (Asia/Dhaka).
  if (monthKey === currentMonthKey) {
    const todayDay = Number(todayKey.slice(8, 10));
    return Math.min(Math.max(todayDay, 0), daysInMonth);
  }

  // Future months should never be requested, but never count future dates.
  return 0;
};

export const buildMonthRange = (monthKey) => {
  // monthKey: YYYY-MM
  const start = `${monthKey}-01`;
  const [year, month] = monthKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1)); // next month
  const nextYear = next.getUTCFullYear();
  const nextMonth = String(next.getUTCMonth() + 1).padStart(2, "0");
  const endExclusive = `${nextYear}-${nextMonth}-01`;
  return { start, endExclusive };
};

const getMonthEndDateKey = (monthKey) => {
  const days = getDaysInCalendarMonth(monthKey);
  return `${monthKey}-${String(days).padStart(2, "0")}`;
};

export const getMonthExpectedRange = ({ monthKey, currentMonthKey, todayKey }) => {
  const start = `${monthKey}-01`;
  const fullMonthEnd = getMonthEndDateKey(monthKey);
  const expectedDayCount = getExpectedDayCountForMonth({ monthKey, currentMonthKey, todayKey });

  // End date is inclusive for expected range.
  let end = fullMonthEnd;
  if (monthKey === currentMonthKey) {
    end = todayKey < fullMonthEnd ? todayKey : fullMonthEnd;
  } else if (monthKey > currentMonthKey) {
    end = `${monthKey}-00`; // yields no valid dates
  }

  return {
    start,
    end,
    expectedDayCount,
    expectedSlotCount: expectedDayCount * SLOTS_PER_DAY,
  };
};

const isDateInRange = (dateKey, start, endInclusive) => {
  return typeof dateKey === "string" && dateKey >= start && dateKey <= endInclusive;
};

export const summarizeMealMonth = ({ monthKey, currentMonthKey, todayKey, mealRecords }) => {
  const { start, end, expectedDayCount, expectedSlotCount } = getMonthExpectedRange({
    monthKey,
    currentMonthKey,
    todayKey,
  });

  let verifiedSlotCount = 0;
  let mealsTotal = 0;
  let riceTotal = 0;

  for (const record of mealRecords) {
    if (!isDateInRange(record?.date, start, end)) continue;

    for (const slotName of MEAL_SLOTS) {
      const slot = record?.[slotName];
      if (!isVerifiedSlot(slot)) continue;

      verifiedSlotCount += 1;
      if (typeof slot.mealCount === "number") mealsTotal += slot.mealCount;
      if (typeof slot.riceCount === "number") riceTotal += slot.riceCount;
    }
  }

  // Business rule (Option A): monthly completeness is based on expected meal slots.
  // Missing MealRecord days are unverified and contribute 3 expected slots automatically.
  // A month with zero expected slots must remain not_recorded, regardless of unexpected records.
  let status = "not_recorded";
  if (expectedSlotCount > 0) {
    if (verifiedSlotCount > 0 && verifiedSlotCount === expectedSlotCount) status = "verified";
    else if (verifiedSlotCount > 0) status = "partial";
  }

  return {
    expectedDayCount,
    expectedSlotCount,
    verifiedSlotCount,
    meals: { value: verifiedSlotCount === 0 ? null : mealsTotal, status },
    rice: { value: verifiedSlotCount === 0 ? null : riceTotal, status },
  };
};

const summarizeDepositMonth = ({
  monthKey,
  currentMonthKey,
  todayKey,
  depositRecords,
}) => {
  const { start } = buildMonthRange(monthKey);
  const fullMonthEnd = getMonthEndDateKey(monthKey);

  // Never include future dates in the current month's deposit total.
  if (monthKey > currentMonthKey) {
    return { value: null, status: "not_recorded", currency: "BDT" };
  }

  const endInclusive =
    monthKey === currentMonthKey && todayKey < fullMonthEnd
      ? todayKey
      : fullMonthEnd;

  const inRange = depositRecords.filter((d) => isDateInRange(d?.date, start, endInclusive));
  const total = inRange.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);

  return {
    value: inRange.length > 0 ? total : null,
    status: inRange.length > 0 ? "recorded" : "not_recorded",
    currency: "BDT",
  };
};

export const getMemberDashboardData = async ({ account, now = new Date() }) => {
  const user = account.user;
  if (!user) {
    const error = new Error("Authenticated account has no linked member profile");
    error.statusCode = 403;
    throw error;
  }

  const isDemo = Boolean(account.isDemo);
  const timeZone = getAppTimeZone(); // PROVISIONAL default (Asia/Dhaka), not approved.
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const currentMonthKey = todayKey.slice(0, 7);
  const last6MonthKeys = getLastNMonthKeys(6, now, timeZone);

  const historyStart = `${last6MonthKeys[0]}-01`;
  const { endExclusive: historyEndExclusive } = buildMonthRange(last6MonthKeys[last6MonthKeys.length - 1]);

  // Reuse the 6-month window records for both current month and history (avoids duplicate queries).
  const [sixMonthMealRecords, sixMonthDeposits] = await Promise.all([
    MealRecord.find({
      user: user._id,
      isDemo,
      date: { $gte: historyStart, $lt: historyEndExclusive },
    }).lean(),
    DepositRecord.find({
      user: user._id,
      isDemo,
      date: { $gte: historyStart, $lt: historyEndExclusive },
    }).lean(),
  ]);

  const currentMonthMealSummary = summarizeMealMonth({
    monthKey: currentMonthKey,
    currentMonthKey,
    todayKey,
    mealRecords: sixMonthMealRecords,
  });
  const currentMonthDeposit = summarizeDepositMonth({
    monthKey: currentMonthKey,
    currentMonthKey,
    todayKey,
    depositRecords: sixMonthDeposits,
  });

  // 6-month history (same slot-completeness rule)
  const history = last6MonthKeys.map((monthKey) => {
    const mealSummary = summarizeMealMonth({
      monthKey,
      currentMonthKey,
      todayKey,
      mealRecords: sixMonthMealRecords,
    });
    const depositSummary = summarizeDepositMonth({
      monthKey,
      currentMonthKey,
      todayKey,
      depositRecords: sixMonthDeposits,
    });

    return {
      monthKey,
      label: monthLabel(monthKey),
      meals: mealSummary.meals.value,
      mealsStatus: mealSummary.meals.status,
      rice: mealSummary.rice.value,
      riceStatus: mealSummary.rice.status,
      deposit: depositSummary.value,
      depositStatus: depositSummary.status,
    };
  });

  return {
    meta: {
      timeZone,
      today: todayKey,
      currentMonth: currentMonthKey,
      historyMonths: 6,
      isDemo,
      note: "Business timezone is provisional (Asia/Dhaka; not approved). Monthly meal/rice status is slot-based (breakfast/lunch/dinner per expected day): verified=all expected slots verified, partial=some verified, not_recorded=none verified. Totals include only verified slots.",
    },
    profile: {
      memberId: user.memberId,
      name: user.name,
      block: user.block,
      room: user.room,
      joinedAt: user.joinedAt,
      status: user.status,
      role: account.role,
      profileImage: resolveStoredImagePath(user.profileImage || "", user?.updatedAt ? String(new Date(user.updatedAt).getTime()) : ""),
      coverImage: resolveStoredImagePath(user.coverImage || "", user?.updatedAt ? String(new Date(user.updatedAt).getTime()) : ""),
      profileImagePath: user.profileImage || "",
      coverImagePath: user.coverImage || "",
    },
    currentMonth: {
      meals: { value: currentMonthMealSummary.meals.value, status: currentMonthMealSummary.meals.status },
      rice: { value: currentMonthMealSummary.rice.value, status: currentMonthMealSummary.rice.status },
      deposit: currentMonthDeposit,
    },
    history,
  };
};
