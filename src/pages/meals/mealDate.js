export const BUSINESS_TIME_ZONE = "Asia/Dhaka";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const MEAL_SLOT_IDS = ["breakfast", "lunch", "dinner"];

export const getDateKeyInTimeZone = (date = new Date(), timeZone = BUSINESS_TIME_ZONE) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

export const isValidDateKey = (dateKey) => {
  if (typeof dateKey !== "string" || !DATE_KEY_PATTERN.test(dateKey)) return false;

  const [year, month, day] = dateKey.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

export const addDaysToDateKey = (dateKey, days) => {
  if (!isValidDateKey(dateKey)) return null;

  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  const nextYear = next.getUTCFullYear();
  const nextMonth = String(next.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(next.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
};

export const getToggleDateBounds = (now = new Date(), timeZone = BUSINESS_TIME_ZONE) => {
  const today = getDateKeyInTimeZone(now, timeZone);
  return {
    today,
    tomorrow: addDaysToDateKey(today, 1),
    timeZone,
  };
};

export const getCurrentMonthKey = (date = new Date(), timeZone = BUSINESS_TIME_ZONE) => (
  getDateKeyInTimeZone(date, timeZone).slice(0, 7)
);

export const isValidMonthKey = (monthKey) => {
  if (typeof monthKey !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) return false;
  const [year, month] = monthKey.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, 1));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1;
};

export const isCurrentOrPastMonth = (monthKey, currentMonthKey) => (
  isValidMonthKey(monthKey) && isValidMonthKey(currentMonthKey) && monthKey <= currentMonthKey
);

export const getMonthLabel = (monthKey) => {
  if (!isValidMonthKey(monthKey)) return "";
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

export const isOffDateAllowed = (dateKey, bounds) => (
  dateKey === bounds?.today || dateKey === bounds?.tomorrow
);

// Date keys are zero-padded YYYY-MM-DD strings, so lexical comparison is chronological.
export const isTodayOrFutureDate = (dateKey, bounds) => (
  isValidDateKey(dateKey) && typeof bounds?.today === "string" && dateKey >= bounds.today
);

export const isValidGuestQuantity = (quantity) => (
  Number.isInteger(Number(quantity)) && Number(quantity) >= 1 && Number(quantity) <= 5
);

export const isValidMealSlot = (slot) => MEAL_SLOT_IDS.includes(slot);

export const canSubmitMealToggle = ({ dateKey, slots, mode, bounds }) => {
  if (!isValidDateKey(dateKey) || !Array.isArray(slots) || slots.length === 0) return false;
  if (mode === "off" && !isOffDateAllowed(dateKey, bounds)) return false;
  return true;
};

export const canSubmitGuestMeal = ({ dateKey, slot, quantity, bounds }) => (
  isTodayOrFutureDate(dateKey, bounds) && isValidMealSlot(slot) && isValidGuestQuantity(quantity)
);

export const canSubmitMealChange = ({ dateKey, slots, bounds }) => (
  isTodayOrFutureDate(dateKey, bounds) &&
  Array.isArray(slots) &&
  slots.length > 0 &&
  slots.every(isValidMealSlot)
);
