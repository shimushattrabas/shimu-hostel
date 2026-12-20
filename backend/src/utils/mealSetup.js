import { addDaysToDateKey, getDateKeyInTimeZone } from "./date.js";

export const WEEKDAY_IDS = [
  "saturday",
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];
export const MEAL_SLOT_IDS = ["breakfast", "lunch", "dinner"];
export const MEAL_CHECK_IN_TIMES = {
  breakfast: { hour: 8, minute: 30 },
  lunch: { hour: 12, minute: 30 },
  dinner: { hour: 18, minute: 0 },
};
export const GUEST_MEAL_CUTOFFS = {
  breakfast: { hour: 7, minute: 0 },
  lunch: { hour: 9, minute: 30 },
  dinner: { hour: 16, minute: 0 },
};
export const MEAL_TIME_ZONE = "Asia/Dhaka";

const errorWithStatus = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const createDefaultWeeklyMeals = () => WEEKDAY_IDS.map((day) => ({
  day,
  breakfast: true,
  lunch: true,
  dinner: true,
}));

export const createDefaultWeeklyRice = () => WEEKDAY_IDS.map((day) => ({
  day,
  breakfast: 1,
  lunch: 1,
  dinner: 1,
}));

export const getWeekdayId = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const sundayFirstIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return WEEKDAY_IDS[(sundayFirstIndex + 1) % WEEKDAY_IDS.length];
};

const normalizeWeeklyRows = (rows, label, normalizeValue) => {
  if (!Array.isArray(rows) || rows.length !== WEEKDAY_IDS.length) {
    throw errorWithStatus(`${label} must include Saturday through Friday.`);
  }

  const byDay = new Map(rows.map((row) => [row?.day, row]));
  if (WEEKDAY_IDS.some((day) => !byDay.has(day)) || byDay.size !== WEEKDAY_IDS.length) {
    throw errorWithStatus(`${label} must include each weekday exactly once.`);
  }

  return WEEKDAY_IDS.map((day) => {
    const row = byDay.get(day);
    return {
      day,
      ...Object.fromEntries(MEAL_SLOT_IDS.map((slot) => [
        slot,
        normalizeValue(row[slot], `${day} ${slot}`),
      ])),
    };
  });
};

export const normalizeWeeklyMeals = (rows) => normalizeWeeklyRows(
  rows,
  "Weekly meal setup",
  (value, label) => {
    if (typeof value !== "boolean") {
      throw errorWithStatus(`${label} must be ON or OFF.`);
    }
    return value;
  }
);

export const normalizeWeeklyRice = (rows) => normalizeWeeklyRows(
  rows,
  "Weekly rice setup",
  (value, label) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw errorWithStatus(`${label} rice quantity must be zero or a positive number.`);
    }
    return Math.round(value * 10000) / 10000;
  }
);

export const getWeeklySettingsForDate = (dateKey, meals, rice) => {
  const day = getWeekdayId(dateKey);
  const mealRow = (Array.isArray(meals) ? meals : []).find((row) => row.day === day);
  const riceRow = (Array.isArray(rice) ? rice : []).find((row) => row.day === day);

  return Object.fromEntries(MEAL_SLOT_IDS.map((slot) => {
    const isOn = mealRow?.[slot] === true;
    return [slot, {
      mealCount: isOn ? 1 : 0,
      riceCount: isOn ? Number(riceRow?.[slot] || 0) : 0,
      source: "weekly",
    }];
  }));
};

export const getAvailableMealSlots = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: MEAL_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const minuteOfDay = Number(values.hour) * 60 + Number(values.minute);

  return MEAL_SLOT_IDS.filter((slot) => {
    const { hour, minute } = MEAL_CHECK_IN_TIMES[slot];
    return minuteOfDay >= hour * 60 + minute;
  });
};

export const getNextThreeMealSlots = (now = new Date()) => {
  const today = getMealBusinessDate(now);
  const scheduledSlots = new Set(getAvailableMealSlots(now));
  const nextSlots = [];

  for (let offset = 0; offset < 3 && nextSlots.length < 3; offset += 1) {
    const date = addDaysToDateKey(today, offset);
    for (const mealSlot of MEAL_SLOT_IDS) {
      if (offset === 0 && scheduledSlots.has(mealSlot)) continue;
      nextSlots.push({ date, mealSlot });
      if (nextSlots.length === 3) break;
    }
  }

  return nextSlots;
};

export const getNextThreeGuestMealSlots = (now = new Date()) => {
  const today = getMealBusinessDate(now);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: MEAL_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const minuteOfDay = Number(values.hour) * 60 + Number(values.minute);
  const result = [];

  for (let offset = 0; offset < 7 && result.length < 3; offset += 1) {
    const date = addDaysToDateKey(today, offset);
    for (const mealSlot of MEAL_SLOT_IDS) {
      if (offset === 0) {
        const cutoff = GUEST_MEAL_CUTOFFS[mealSlot];
        if (minuteOfDay >= cutoff.hour * 60 + cutoff.minute) continue;
      }
      result.push({ date, mealSlot });
      if (result.length === 3) break;
    }
  }

  return result;
};

export const getMealBusinessDate = (now = new Date()) => (
  getDateKeyInTimeZone(now, MEAL_TIME_ZONE)
);

export const normalizeRequestValues = (value, slot, current = {}) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw errorWithStatus(`Invalid ${slot} request.`);
  }
  const mealCount = value.mealCount === undefined ? current.mealCount || 0 : value.mealCount;
  const riceCount = value.riceCount === undefined ? current.riceCount || 0 : value.riceCount;
  if (!Number.isInteger(mealCount) || mealCount < 0) {
    throw errorWithStatus(`${slot} meal count must be a whole number zero or greater.`);
  }
  if (typeof riceCount !== "number" || !Number.isFinite(riceCount) || riceCount < 0) {
    throw errorWithStatus(`${slot} rice quantity must be zero or a positive number.`);
  }
  if (mealCount === 0 && riceCount > 0) {
    throw errorWithStatus(`${slot} rice cannot be requested without a meal.`);
  }
  return {
    mealCount,
    riceCount: Math.round(riceCount * 10000) / 10000,
    source: "manual",
  };
};

export const normalizeGuestRequestValues = (value, slot, current = {}) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw errorWithStatus(`Invalid ${slot} guest request.`);
  }
  const mealCount = value.mealCount === undefined ? current.mealCount || 0 : value.mealCount;
  const riceCount = value.riceCount === undefined ? current.riceCount || 0 : value.riceCount;
  if (!Number.isInteger(mealCount) || mealCount < 0 || mealCount > 5) {
    throw errorWithStatus(`${slot} guest meals must be a whole number from zero to five.`);
  }
  if (typeof riceCount !== "number" || !Number.isFinite(riceCount) || riceCount < 0) {
    throw errorWithStatus(`${slot} guest rice quantity must be zero or a positive number.`);
  }
  if (mealCount === 0 && riceCount > 0) {
    throw errorWithStatus(`${slot} guest rice cannot be requested without guest meals.`);
  }
  return {
    mealCount,
    riceCount: Math.round(riceCount * 10000) / 10000,
    source: "manual",
  };
};
