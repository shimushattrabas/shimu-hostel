import MealRequest from "../models/MealRequest.js";
import MealCheckIn from "../models/MealCheckIn.js";
import MealRecord from "../models/MealRecord.js";
import User from "../models/User.js";
import {
  MEAL_SLOT_IDS,
  createDefaultWeeklyMeals,
  createDefaultWeeklyRice,
  getAvailableMealSlots,
  getMealBusinessDate,
  getNextThreeMealSlots,
  getNextThreeGuestMealSlots,
  getWeekdayId,
  getWeeklySettingsForDate,
  normalizeGuestRequestValues,
  normalizeRequestValues,
  normalizeWeeklyMeals,
  normalizeWeeklyRice,
} from "../utils/mealSetup.js";
import { addDaysToDateKey } from "../utils/date.js";

const requestError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getActiveUser = async (account, UserModel = User) => {
  const userId = account?.user?._id || account?.user;
  if (!userId) throw requestError("An active member profile is required.", 403);
  const user = await UserModel.findOne({ _id: userId, status: "active" });
  if (!user) throw requestError("An active member profile is required.", 403);
  return user;
};

const getWeeklyPreferenceRows = (user) => ({
  weeklyMeals: Array.isArray(user.weeklyMealSetup) && user.weeklyMealSetup.length
    ? user.weeklyMealSetup
    : createDefaultWeeklyMeals(),
  weeklyRice: Array.isArray(user.weeklyRiceSetup) && user.weeklyRiceSetup.length
    ? user.weeklyRiceSetup
    : createDefaultWeeklyRice(),
});

const normalizedWeeklySettings = (user) => {
  const preferences = getWeeklyPreferenceRows(user);
  return {
    weeklyMeals: normalizeWeeklyMeals(preferences.weeklyMeals),
    weeklyRice: normalizeWeeklyRice(preferences.weeklyRice),
  };
};

const guestSlotKey = (slot) => `${slot}Guest`;
const mealSlotOrder = new Map(MEAL_SLOT_IDS.map((slot, index) => [slot, index]));

const compareMealPoints = (date, mealSlot, boundaryDate, boundaryMealSlot) => (
  date === boundaryDate
    ? mealSlotOrder.get(mealSlot) - mealSlotOrder.get(boundaryMealSlot)
    : date < boundaryDate ? -1 : 1
);

const isAtOrAfterMealBoundary = (date, mealSlot, boundaryDate, boundaryMealSlot) => (
  compareMealPoints(date, mealSlot, boundaryDate, boundaryMealSlot) >= 0
);

const isGloballyPaused = (pause, date, mealSlot) => {
  if (!pause?.startDate || !isAtOrAfterMealBoundary(
    date,
    mealSlot,
    pause.startDate,
    pause.startMealSlot || "breakfast"
  )) {
    return false;
  }
  if (pause.active) return true;
  if (!pause.resumeFrom) return false;
  return !isAtOrAfterMealBoundary(
    date,
    mealSlot,
    pause.resumeFrom,
    pause.resumeFromMealSlot || "breakfast"
  );
};

const getMemberSlotStates = async ({
  user,
  slots,
  isDemo,
  now,
  CheckInModel = MealCheckIn,
  RecordModel = MealRecord,
}) => {
  if (!slots.length) return new Map();
  const dates = [...new Set(slots.map(({ date }) => date))];
  const [checkIns, records] = await Promise.all([
    CheckInModel.find({
      date: { $in: dates },
      block: user.block,
      isDemo,
      "entries.user": user._id,
    }).select("date mealSlot status").lean(),
    RecordModel.find({
      user: user._id,
      date: { $in: dates },
      isDemo,
    }).select("date breakfast lunch dinner").lean(),
  ]);
  const checkInBySlot = new Map(
    checkIns.map((checkIn) => [`${checkIn.date}:${checkIn.mealSlot}`, checkIn])
  );
  const recordByDate = new Map(records.map((record) => [record.date, record]));
  const today = getMealBusinessDate(now);
  const dueToday = new Set(getAvailableMealSlots(now));

  return new Map(slots.map(({ date, mealSlot }) => {
    const checkIn = checkInBySlot.get(`${date}:${mealSlot}`);
    const record = recordByDate.get(date);
    const isRecorded = record?.[mealSlot]?.status === "verified";
    const isScheduled = date < today || (date === today && dueToday.has(mealSlot));
    const confirmed = checkIn?.status === "confirmed" || isRecorded;
    return [`${date}:${mealSlot}`, {
      locked: Boolean(checkIn || isRecorded || isScheduled),
      confirmed,
      queued: Boolean(checkIn && checkIn.status !== "confirmed"),
    }];
  }));
};

const getUpcomingSlotValues = async ({
  user,
  now,
  isDemo,
  MealRequestModel,
  CheckInModel,
  RecordModel,
}) => {
  const scheduled = getNextThreeMealSlots(now);
  const dateKeys = [...new Set(scheduled.map(({ date }) => date))];
  const requests = new Map();
  for (const date of dateKeys) {
    const request = await ensureDailyRequest({ user, date, isDemo, MealRequestModel });
    requests.set(date, request);
  }
  const states = await getMemberSlotStates({
    user,
    slots: scheduled,
    isDemo,
    now,
    CheckInModel,
    RecordModel,
  });
  const weekly = normalizedWeeklySettings(user);

  return scheduled.map(({ date, mealSlot }) => {
    const request = requests.get(date);
    const weekday = getWeekdayId(date);
    const weeklyMeal = weekly.weeklyMeals.find((row) => row.day === weekday)?.[mealSlot];
    const weeklyRice = weekly.weeklyRice.find((row) => row.day === weekday)?.[mealSlot] || 0;
    const state = states.get(`${date}:${mealSlot}`);
    return {
      date,
      weekday,
      mealSlot,
      mealCount: request[mealSlot]?.mealCount || 0,
      riceCount: request[mealSlot]?.riceCount || 0,
      source: request[mealSlot]?.source || "weekly",
      weeklyMealCount: weeklyMeal ? 1 : 0,
      weeklyRiceCount: weeklyMeal ? weeklyRice : 0,
      status: request[mealSlot]?.mealCount ? "on" : "off",
      globallyPaused: isGloballyPaused(user.mealPause, date, mealSlot),
      editable: !state.locked,
      lockStatus: state.confirmed ? "confirmed" : state.locked ? "locked" : "editable",
    };
  });
};

const buildDailyRequestDefaults = ({ user, date, isDemo }) => {
  const preferences = normalizedWeeklySettings(user);
  const slots = getWeeklySettingsForDate(date, preferences.weeklyMeals, preferences.weeklyRice);
  return {
    user: user._id,
    date,
    block: user.block,
    isDemo,
    ...Object.fromEntries(MEAL_SLOT_IDS.map((slot) => [slot, slots[slot]])),
    ...Object.fromEntries(MEAL_SLOT_IDS.map((slot) => [
      guestSlotKey(slot),
      { mealCount: 0, riceCount: 0, source: "weekly" },
    ])),
  };
};

export const ensureDailyRequest = async ({ user, date, isDemo, MealRequestModel = MealRequest }) => {
  const defaults = buildDailyRequestDefaults({ user, date, isDemo });
  let request = await MealRequestModel.findOneAndUpdate(
    { user: user._id, date, isDemo },
    { $setOnInsert: defaults },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // Weekly changes refresh only generated defaults; date-specific manual choices win.
  const preferences = normalizedWeeklySettings(user);
  const nextSlots = getWeeklySettingsForDate(date, preferences.weeklyMeals, preferences.weeklyRice);
  const pause = user.mealPause || {};
  let changed = false;
  for (const slot of MEAL_SLOT_IDS) {
    if (isGloballyPaused(pause, date, slot)) {
      const pausedSlot = { mealCount: 0, riceCount: 0, source: "weekly" };
      const current = request[slot] || {};
      if (current.mealCount !== 0 || current.riceCount !== 0 || current.source !== "manual") {
        request[slot] = pausedSlot;
        changed = true;
      }
    } else if (request[slot]?.source !== "manual") {
      const current = request[slot] || {};
      if (
        current.mealCount !== nextSlots[slot].mealCount ||
        current.riceCount !== nextSlots[slot].riceCount ||
        current.source !== "weekly"
      ) {
        request[slot] = nextSlots[slot];
        changed = true;
      }
    }
  }
  if (request.block !== user.block) {
    request.block = user.block;
    changed = true;
  }
  if (changed) {
    await request.save();
    request = await MealRequestModel.findById(request._id);
  }
  return request;
};

const toPublicMealRequest = (request, user) => {
  const weekday = getWeekdayId(request.date);
  const weeklyRice = normalizedWeeklySettings(user).weeklyRice.find((row) => row.day === weekday);
  return {
    id: String(request._id),
    date: request.date,
    weekday,
    weeklyRiceBySlot: Object.fromEntries(MEAL_SLOT_IDS.map((slot) => [
      slot,
      Number(weeklyRice?.[slot] || 0),
    ])),
    slots: Object.fromEntries(MEAL_SLOT_IDS.map((slot) => [
      slot,
      {
        mealCount: request[slot]?.mealCount || 0,
        riceCount: request[slot]?.riceCount || 0,
        source: request[slot]?.source || "weekly",
      },
    ])),
    guests: Object.fromEntries(MEAL_SLOT_IDS.map((slot) => [
      slot,
      {
        mealCount: request[guestSlotKey(slot)]?.mealCount || 0,
        riceCount: request[guestSlotKey(slot)]?.riceCount || 0,
        source: request[guestSlotKey(slot)]?.source || "weekly",
      },
    ])),
  };
};

const validateRequestDate = (date, now) => {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw requestError("Choose a valid date.");
  }
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw requestError("Choose a valid date.");
  }
  if (date < getMealBusinessDate(now)) {
    throw requestError("Past dates cannot be changed.");
  }
};

export const getMealSettings = async ({ account, UserModel = User }) => {
  const user = await getActiveUser(account, UserModel);
  return normalizedWeeklySettings(user);
};

export const getUpcomingMealRequests = async ({
  account,
  now = new Date(),
  UserModel = User,
  MealRequestModel = MealRequest,
  CheckInModel = MealCheckIn,
  RecordModel = MealRecord,
}) => {
  const user = await getActiveUser(account, UserModel);
  const slots = await getUpcomingSlotValues({
    user,
    now,
    isDemo: Boolean(account.isDemo),
    MealRequestModel,
    CheckInModel,
    RecordModel,
  });
  return {
    slots,
    pause: {
      active: Boolean(user.mealPause?.active),
      startDate: user.mealPause?.startDate || null,
      startMealSlot: user.mealPause?.startMealSlot || null,
      resumeFrom: user.mealPause?.resumeFrom || null,
      resumeFromMealSlot: user.mealPause?.resumeFromMealSlot || null,
    },
  };
};

export const getMemberGuestMealRequests = async ({
  account,
  now = new Date(),
  UserModel = User,
  MealRequestModel = MealRequest,
  CheckInModel = MealCheckIn,
  RecordModel = MealRecord,
}) => {
  const user = await getActiveUser(account, UserModel);
  const today = getMealBusinessDate(now);
  const requests = await MealRequestModel.find({
    user: user._id,
    isDemo: Boolean(account.isDemo),
    date: { $gte: today },
    $or: MEAL_SLOT_IDS.map((slot) => ({ [`${slot}Guest.mealCount`]: { $gt: 0 } })),
  }).sort({ date: 1 }).lean();
  const slots = requests.flatMap((request) => MEAL_SLOT_IDS
    .filter((slot) => (request[guestSlotKey(slot)]?.mealCount || 0) > 0)
    .map((mealSlot) => ({ date: request.date, mealSlot })));
  const states = await getMemberSlotStates({
    user,
    slots,
    isDemo: Boolean(account.isDemo),
    now,
    CheckInModel,
    RecordModel,
  });

  const existing = slots.flatMap(({ date, mealSlot }) => {
    const request = requests.find((item) => item.date === date);
    const guest = request?.[guestSlotKey(mealSlot)] || {};
    const state = states.get(`${date}:${mealSlot}`);
    if (state.confirmed) return [];
    return [{
      date,
      mealSlot,
      mealCount: guest.mealCount || 0,
      riceCount: guest.riceCount || 0,
      status: state.locked ? "locked" : "pending",
      editable: !state.locked,
    }];
  });
  return existing;
};

export const getAvailableGuestMealSlots = ({ now = new Date() }) =>
  getNextThreeGuestMealSlots(now);

export const saveMealSettings = async ({
  account,
  weeklyMeals,
  weeklyRice,
  UserModel = User,
}) => {
  const meals = normalizeWeeklyMeals(weeklyMeals);
  const rice = normalizeWeeklyRice(weeklyRice);
  const user = await getActiveUser(account, UserModel);
  user.weeklyMealSetup = meals;
  user.weeklyRiceSetup = rice;
  await user.save();
  return normalizedWeeklySettings(user);
};

export const getMealPauseStatus = async ({ account, UserModel = User }) => {
  const user = await getActiveUser(account, UserModel);
  return {
    active: Boolean(user.mealPause?.active),
    startDate: user.mealPause?.startDate || null,
    startMealSlot: user.mealPause?.startMealSlot || null,
    resumeFrom: user.mealPause?.resumeFrom || null,
    resumeFromMealSlot: user.mealPause?.resumeFromMealSlot || null,
  };
};

export const saveMealPause = async ({
  account,
  action,
  date,
  mealSlot,
  now = new Date(),
  UserModel = User,
  MealRequestModel = MealRequest,
}) => {
  if (!["off", "on"].includes(action)) throw requestError("Choose a valid meal pause action.");
  validateRequestDate(date, now);
  const upcoming = getNextThreeMealSlots(now);
  const selectedMealSlot = mealSlot || upcoming.find((slot) => slot.date === date)?.mealSlot;
  if (!MEAL_SLOT_IDS.includes(selectedMealSlot) ||
      !upcoming.some((slot) => slot.date === date && slot.mealSlot === selectedMealSlot)) {
    throw requestError("Choose one of the next three eligible meal slots.", 409);
  }
  const user = await getActiveUser(account, UserModel);

  if (action === "off") {
    user.mealPause = {
      active: true,
      startDate: date,
      startMealSlot: selectedMealSlot,
      resumeFrom: null,
      resumeFromMealSlot: null,
    };
  } else {
    const pause = user.mealPause || {};
    const startsAtOrBeforeSelected = pause.startDate && isAtOrAfterMealBoundary(
      date,
      selectedMealSlot,
      pause.startDate,
      pause.startMealSlot || "breakfast"
    );
    const resumeBoundary = pause.resumeFrom && compareMealPoints(
      pause.resumeFrom,
      pause.resumeFromMealSlot || "breakfast",
      date,
      selectedMealSlot
    ) > 0;
    const canMoveResumeEarlier = !pause.active &&
      pause.resumeFrom &&
      startsAtOrBeforeSelected &&
      resumeBoundary;
    if (!pause.active && !canMoveResumeEarlier) {
      throw requestError("Meals are already active.", 409);
    }
    if (pause.active && !startsAtOrBeforeSelected) {
      throw requestError("The selected meal is outside the active pause.", 409);
    }
    user.mealPause = {
      active: false,
      startDate: pause.startDate || date,
      startMealSlot: pause.startMealSlot || "breakfast",
      resumeFrom: date,
      resumeFromMealSlot: selectedMealSlot,
    };
  }
  await user.save();

  for (const slot of upcoming) {
    await ensureDailyRequest({
      user,
      date: slot.date,
      isDemo: Boolean(account.isDemo),
      MealRequestModel,
    });
  }
  return getMealPauseStatus({ account, now, UserModel });
};

export const getDailyMealRequest = async ({
  account,
  date,
  now = new Date(),
  UserModel = User,
  MealRequestModel = MealRequest,
}) => {
  validateRequestDate(date, now);
  const user = await getActiveUser(account, UserModel);
  const request = await ensureDailyRequest({
    user,
    date,
    isDemo: Boolean(account.isDemo),
    MealRequestModel,
  });
  return toPublicMealRequest(request, user);
};

export const updateDailyMealRequest = async ({
  account,
  date,
  slots,
  guests,
  now = new Date(),
  UserModel = User,
  MealRequestModel = MealRequest,
  CheckInModel = MealCheckIn,
  RecordModel = MealRecord,
}) => {
  validateRequestDate(date, now);
  if (
    (slots !== undefined && (!slots || typeof slots !== "object" || Array.isArray(slots))) ||
    (guests !== undefined && (!guests || typeof guests !== "object" || Array.isArray(guests)))
  ) {
    throw requestError("Invalid meal request data.");
  }
  const user = await getActiveUser(account, UserModel);
  const slotEntries = Object.entries(slots || {});
  const guestEntries = Object.entries(guests || {});
  for (const [slot] of slotEntries) {
    if (!MEAL_SLOT_IDS.includes(slot)) throw requestError("Invalid meal slot.");
  }
  for (const [slot] of guestEntries) {
    if (!MEAL_SLOT_IDS.includes(slot)) throw requestError("Invalid guest meal slot.");
  }

  if (slotEntries.length) {
    const upcoming = getNextThreeMealSlots(now);
    for (const [slot] of slotEntries) {
      if (!upcoming.some((item) => item.date === date && item.mealSlot === slot)) {
        throw requestError("Only the next three upcoming meal slots can be changed.", 409);
      }
    }
    if (slotEntries.some(([slot]) => isGloballyPaused(user.mealPause, date, slot))) {
      throw requestError("Meals are on a global pause. Use Turn Meal ON before changing individual meal requests.", 409);
    }
  }
  if (guestEntries.length) {
    const availableGuests = getNextThreeGuestMealSlots(now);
    for (const [slot] of guestEntries) {
      if (!availableGuests.some((item) => item.date === date && item.mealSlot === slot)) {
        throw requestError(`The guest meal cutoff for ${slot} has passed or this slot is not available.`, 409);
      }
    }
  }
  if (slotEntries.length || guestEntries.length) {
    const states = await getMemberSlotStates({
      user,
      slots: [...new Set([...slotEntries, ...guestEntries].map(([mealSlot]) => ({ date, mealSlot })))],
      isDemo: Boolean(account.isDemo),
      now,
      CheckInModel,
      RecordModel,
    });
    for (const [slot] of [...slotEntries, ...guestEntries]) {
      if (states.get(`${date}:${slot}`)?.locked) {
        throw requestError(`${slot} has entered manager check-in and can no longer be changed.`, 409);
      }
    }
  }

  const request = await ensureDailyRequest({
    user,
    date,
    isDemo: Boolean(account.isDemo),
    MealRequestModel,
  });

  const turnsMealOff = Object.values(slots || {}).some(
    (value) => value && typeof value === "object" && value.mealCount === 0
  );
  if (turnsMealOff && date > addDaysToDateKey(getMealBusinessDate(now), 1)) {
    throw requestError("Turning a meal off is available only for today and tomorrow.");
  }

  for (const [slot, value] of slotEntries) {
    request[slot] = normalizeRequestValues(value, slot, request[slot]);
  }
  for (const [slot, value] of guestEntries) {
    request[guestSlotKey(slot)] = normalizeGuestRequestValues(
      value,
      slot,
      request[guestSlotKey(slot)]
    );
  }

  const totalGuestMeals = MEAL_SLOT_IDS.reduce(
    (total, slot) => total + (request[guestSlotKey(slot)]?.mealCount || 0),
    0
  );
  if (totalGuestMeals > 5) {
    throw requestError("Guest meals across one date cannot exceed five.");
  }

  await request.save();
  return toPublicMealRequest(request, user);
};

