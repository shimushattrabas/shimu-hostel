import MealRecord from "../models/MealRecord.js";
import MealRequest from "../models/MealRequest.js";
import MealCheckIn from "../models/MealCheckIn.js";
import { summarizePersonalMealRecord } from "../utils/mealRecordTotals.js";
import { MEAL_SLOTS, buildMonthRange, getMonthExpectedRange, summarizeMealMonth } from "./dashboardService.js";
import {
  getAppTimeZone,
  getDateKeyInTimeZone,
  getDaysInCalendarMonth,
  getWeekdayLabel,
  isValidMonthKey,
  monthLabel,
} from "../utils/date.js";
import User from "../models/User.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";
import { buildManagerMealRecordsView } from "../utils/managerMealRecords.js";
import {
  buildManagerDailyMealRecordsView,
  normalizeManagerGuestQuantities,
  normalizeManagerMealSlots,
  validateEditableMealDate,
} from "../utils/managerMealEditing.js";

const summarizeDay = (record) => {
  const summary = summarizePersonalMealRecord(record);
  const slots = summary.slots;
  const verifiedCount = summary.verifiedSlotCount;
  const overallStatus = verifiedCount === MEAL_SLOTS.length
    ? "verified"
    : verifiedCount > 0
      ? "partial"
      : "not_recorded";

  return { slots, verifiedCount, overallStatus };
};

export const getMemberTodayMealData = async ({ account, date, now = new Date() }) => {
  const user = account?.user;
  if (!user) {
    const error = new Error("Authenticated account has no linked member profile");
    error.statusCode = 403;
    throw error;
  }

  const isDemo = Boolean(account.isDemo);
  const timeZone = getAppTimeZone(); // Asia/Dhaka (project business timezone)
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const dateKey = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : todayKey;
  if (dateKey > todayKey) {
    const error = new Error("Future meal information cannot be viewed.");
    error.statusCode = 400;
    throw error;
  }

  const record = await MealRecord.findOne({
    user: user._id,
    isDemo,
    date: dateKey,
  }).lean();
  let request = await MealRequest.findOne({
    user: user._id,
    isDemo,
    date: dateKey,
  }).lean();
  const guestCheckIns = await MealCheckIn.find({
    date: dateKey,
    isDemo,
    block: user.block,
    "entries.user": user._id,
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
      date: dateKey,
      hasRecord: Boolean(record),
      overallStatus,
      slots,
      totals,
      requested: Object.fromEntries(MEAL_SLOTS.map((slotName) => [
        slotName,
        (() => {
          const checkIn = guestCheckIns.find((item) => item.mealSlot === slotName);
          const mealCount = request?.[slotName]?.mealCount || 0;
          const riceCount = request?.[slotName]?.riceCount || 0;
          return {
            mealCount,
            riceCount,
            status: record?.[slotName]?.status === "verified"
              ? "confirmed"
              : checkIn
                ? "pending"
                : mealCount > 0 || riceCount > 0
                  ? "requested"
                  : "none",
          };
        })(),
      ])),
      guests: Object.fromEntries(MEAL_SLOTS.map((slotName) => [
        slotName,
        (() => {
          const checkIn = guestCheckIns.find((item) => item.mealSlot === slotName);
          const entry = checkIn?.entries?.find((item) => String(item.user) === String(user._id));
          const confirmed = checkIn?.status === "confirmed";
          return {
            mealCount: confirmed ? (entry?.actual?.guestMealCount || 0) : 0,
            riceCount: confirmed ? (entry?.actual?.guestRiceCount || 0) : 0,
            requestedMealCount: request?.[`${slotName}Guest`]?.mealCount || 0,
            requestedRiceCount: request?.[`${slotName}Guest`]?.riceCount || 0,
          };
        })(),
      ])),
    },
  };
};

export const getAdminMealInfoData = async ({ account, date, now = new Date(), MealRecordModel = MealRecord }) => {
  if (account?.role !== "admin") {
    const error = new Error("Admin account required");
    error.statusCode = 403;
    throw error;
  }
  if (account.user) {
    return getMemberTodayMealData({ account, date, now });
  }
  const timeZone = getAppTimeZone();
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const dateKey = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayKey;
  if (dateKey > todayKey) {
    const error = new Error("Future meal information cannot be viewed.");
    error.statusCode = 400;
    throw error;
  }
  const records = await MealRecordModel.find({
    date: dateKey,
    isDemo: Boolean(account.isDemo),
  }).lean();
  const checkIns = await MealCheckIn.find({
    date: dateKey,
    isDemo: Boolean(account.isDemo),
  }).lean();
  const slots = {};
  const guests = {};
  for (const slotName of MEAL_SLOTS) {
    let mealCount = 0;
    let riceCount = 0;
    let verified = false;
    for (const record of records) {
      if (record[slotName]?.status === "verified") {
        verified = true;
        mealCount += Number(record[slotName].mealCount || 0);
        riceCount += Number(record[slotName].riceCount || 0);
      }
    }
    let guestMealCount = 0;
    let guestRiceCount = 0;
    let guestConfirmed = false;
    for (const checkIn of checkIns) {
      if (checkIn.mealSlot !== slotName || checkIn.status !== "confirmed") continue;
      guestConfirmed = true;
      for (const entry of checkIn.entries || []) {
        guestMealCount += Number(entry.actual?.guestMealCount || 0);
        guestRiceCount += Number(entry.actual?.guestRiceCount || 0);
      }
    }
    slots[slotName] = verified
      ? { status: "verified", mealCount, riceCount }
      : { status: "not_recorded", mealCount: null, riceCount: null };
    guests[slotName] = guestConfirmed
      ? { mealCount: guestMealCount, riceCount: guestRiceCount, status: "confirmed" }
      : { mealCount: 0, riceCount: 0, status: "none" };
  }
  const verifiedCount = MEAL_SLOTS.filter((slotName) => slots[slotName].status === "verified").length;
  return {
    meta: { timeZone, today: todayKey, isDemo: Boolean(account.isDemo), scope: "hostel-actual" },
    profile: { name: "Shimu Hostel", block: "A & B", room: "" },
    today: {
      date: dateKey,
      hasRecord: records.length > 0,
      overallStatus: verifiedCount === MEAL_SLOTS.length ? "verified" : verifiedCount > 0 ? "partial" : "not_recorded",
      slots,
      requested: {},
      guests,
      totals: {
        mealCount: verifiedCount ? MEAL_SLOTS.reduce((sum, slotName) => sum + (slots[slotName].mealCount || 0), 0) : null,
        riceCount: verifiedCount ? MEAL_SLOTS.reduce((sum, slotName) => sum + (slots[slotName].riceCount || 0), 0) : null,
      },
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
    const dayMealCount = Object.values(slots).reduce(
      (sum, slot) => sum + (slot.status === "verified" ? Number(slot.mealCount || 0) : 0),
      0
    );
    const dayRiceCount = Object.values(slots).reduce(
      (sum, slot) => sum + (slot.status === "verified" ? Number(slot.riceCount || 0) : 0),
      0
    );

    days.push({
      date,
      weekday: getWeekdayLabel(date),
      hasRecord: Boolean(record),
      isExpectedDate: date >= expectedStart && date <= expectedEnd,
      isFutureDate: date > todayKey,
      overallStatus,
      mealCount: dayMealCount,
      riceCount: dayRiceCount,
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

export const getManagerMealRecordsData = async ({
  account,
  monthKey,
  now = new Date(),
  UserModel = User,
  MealRecordModel = MealRecord,
}) => {
  const timeZone = getAppTimeZone();
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const currentMonthKey = todayKey.slice(0, 7);
  const selectedMonth = monthKey || currentMonthKey;

  if (!isValidMonthKey(selectedMonth)) {
    const error = new Error("Invalid month. Use YYYY-MM.");
    error.statusCode = 400;
    throw error;
  }
  if (selectedMonth > currentMonthKey) {
    const error = new Error("Future months cannot be viewed.");
    error.statusCode = 400;
    throw error;
  }

  const { start } = buildMonthRange(selectedMonth);
  const daysInMonth = getDaysInCalendarMonth(selectedMonth);
  const expectedEnd = selectedMonth === currentMonthKey
    ? todayKey
    : `${selectedMonth}-${String(daysInMonth).padStart(2, "0")}`;
  const isDemo = Boolean(account?.isDemo);
  const users = await UserModel.find({
    status: "active",
    isDemo,
    block: { $in: ["A", "B"] },
  })
    .select("memberId name block room profileImage updatedAt")
    .lean();
  const userIds = users.map((user) => user._id);
  const records = userIds.length === 0
    ? []
    : await MealRecordModel.find({
        user: { $in: userIds },
        isDemo,
        date: { $gte: start, $lte: expectedEnd },
      })
        .select("user date breakfast lunch dinner guestMealCount guestRiceCount")
        .lean();

  const managedBlocks = Array.isArray(account?.managedBlocks)
    ? account.managedBlocks.filter((block) => block === "A" || block === "B")
    : [];
  const usesAssignedBlockOrder = managedBlocks.length > 0;
  const profileBlock = account?.role !== "admin" ? account?.user?.block : "";
  const preferredBlock = usesAssignedBlockOrder
    ? managedBlocks[0]
    : profileBlock === "A" || profileBlock === "B"
      ? profileBlock
      : "A";
  const blockOrder = usesAssignedBlockOrder
    ? [...new Set([...managedBlocks, "A", "B"])]
    : [preferredBlock, preferredBlock === "A" ? "B" : "A"];
  const members = users.map((user) => ({
    ...user,
    profileImage: resolveStoredImagePath(
      user.profileImage || "",
      user.updatedAt ? String(new Date(user.updatedAt).getTime()) : ""
    ),
  }));
  const view = buildManagerMealRecordsView({
    members,
    records,
    monthKey: selectedMonth,
    currentMonthKey,
    todayKey,
    blockOrder,
  });

  return {
    success: true,
    meta: {
      timeZone,
      currentMonth: currentMonthKey,
      selectedMonth,
      monthLabel: monthLabel(selectedMonth),
      isDemo,
      blockOrder,
      blockOrderSource: usesAssignedBlockOrder
        ? "managedBlocks"
        : profileBlock === "A" || profileBlock === "B"
          ? "managerProfile"
          : "default",
    },
    ...view,
  };
};

const getManagerEditableDate = (date, now) => {
  const timeZone = getAppTimeZone();
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  return {
    timeZone,
    todayKey,
    dateKey: validateEditableMealDate(date || todayKey, todayKey),
  };
};

export const getManagerDailyMealRecordsData = async ({
  account,
  date,
  now = new Date(),
  UserModel = User,
  MealRecordModel = MealRecord,
}) => {
  const { timeZone, todayKey, dateKey } = getManagerEditableDate(date, now);
  const isDemo = Boolean(account?.isDemo);
  const users = await UserModel.find({
    status: "active",
    isDemo,
    block: { $in: ["A", "B"] },
  })
    .select("memberId name block room profileImage updatedAt")
    .lean();
  const userIds = users.map((user) => user._id);
  const records = userIds.length === 0
    ? []
    : await MealRecordModel.find({
        user: { $in: userIds },
        isDemo,
        date: dateKey,
      })
        .select("user breakfast lunch dinner status guestMealCount guestRiceCount")
        .lean();

  const members = users.map((user) => ({
    ...user,
    profileImage: resolveStoredImagePath(
      user.profileImage || "",
      user.updatedAt ? String(new Date(user.updatedAt).getTime()) : ""
    ),
  }));

  return {
    timeZone,
    today: todayKey,
    isDemo,
    ...buildManagerDailyMealRecordsView({ members, records, date: dateKey }),
  };
};

export const saveManagerDailyMealRecordData = async ({
  account,
  memberId,
  date,
  slots,
  guest,
  now = new Date(),
  UserModel = User,
  MealRecordModel = MealRecord,
}) => {
  if (typeof memberId !== "string" || !memberId.trim()) {
    const error = new Error("Member ID is required.");
    error.statusCode = 400;
    throw error;
  }

  const { timeZone, todayKey, dateKey } = getManagerEditableDate(date, now);
  const hasSlots = slots !== undefined;
  const hasGuest = guest !== undefined;
  if (!hasSlots && !hasGuest) {
    const error = new Error("Meal slot or guest quantities are required.");
    error.statusCode = 400;
    throw error;
  }
  const normalizedSlots = hasSlots ? normalizeManagerMealSlots(slots) : null;
  const normalizedGuest = hasGuest ? normalizeManagerGuestQuantities(guest) : null;
  const isDemo = Boolean(account?.isDemo);
  const member = await UserModel.findOne({
    memberId: memberId.trim(),
    status: "active",
    isDemo,
    block: { $in: ["A", "B"] },
  })
    .select("_id memberId name block room")
    .lean();

  if (!member) {
    const error = new Error("Active Block A or Block B member not found.");
    error.statusCode = 404;
    throw error;
  }

  const recordFilter = {
    user: member._id,
    date: dateKey,
    isDemo,
  };
  const recordFields = {
    user: member._id,
    date: dateKey,
    block: member.block,
    isDemo,
    ...(normalizedSlots ? normalizedSlots : {}),
    ...(normalizedSlots ? { status: "verified" } : {}),
    ...(normalizedGuest ? normalizedGuest : {}),
  };
  const saveRecord = async (upsert) => {
    const saved = await MealRecordModel.findOneAndUpdate(
      recordFilter,
      { $set: recordFields },
      {
        new: true,
        upsert,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();
    return saved;
  };

  let record;
  try {
    record = await saveRecord(true);
  } catch (error) {
    if (error.code !== 11000) throw error;
    record = await saveRecord(false);
    if (!record) {
      const conflict = new Error("The meal record changed while saving. Please retry.");
      conflict.statusCode = 409;
      throw conflict;
    }
  }

  if (!record) {
    throw new Error("Meal record could not be saved.");
  }

  const verifiedSlots = MEAL_SLOTS
    .map((slotName) => record[slotName])
    .filter((slot) => slot?.status === "verified");
  const memberTotals = verifiedSlots.reduce((sum, slot) => ({
    meals: sum.meals + (Number.isFinite(slot.mealCount) ? slot.mealCount : 0),
    rice: sum.rice + (Number.isFinite(slot.riceCount) ? slot.riceCount : 0),
  }), { meals: 0, rice: 0 });
  const guestMealCount = Number.isFinite(record.guestMealCount) ? record.guestMealCount : null;
  const guestRiceCount = Number.isFinite(record.guestRiceCount) ? record.guestRiceCount : null;
  const hasKnownTotals = verifiedSlots.length > 0;

  return {
    timeZone,
    today: todayKey,
    date: dateKey,
    member: {
      memberId: member.memberId,
      name: member.name,
      block: member.block,
      room: member.room,
    },
    hasRecord: true,
    slots: Object.fromEntries(MEAL_SLOTS.map((slotName) => [
      slotName,
      {
        status: record[slotName]?.status || "not_recorded",
        mealCount: Number.isFinite(record[slotName]?.mealCount) ? record[slotName].mealCount : 0,
        riceCount: Number.isFinite(record[slotName]?.riceCount) ? record[slotName].riceCount : 0,
      },
    ])),
    status: record.status || "not_recorded",
    guestMealCount,
    guestRiceCount,
    totals: hasKnownTotals
      ? {
        meals: memberTotals.meals,
        rice: memberTotals.rice,
      }
      : { meals: null, rice: null },
  };
};
