/**
 * Date helpers for dashboard calculations.
 *
 * The application business timezone is Asia/Dhaka.
 */
const DEFAULT_TIMEZONE = "Asia/Dhaka";

export const getAppTimeZone = () => DEFAULT_TIMEZONE;

export const getDateKeyInTimeZone = (date = new Date(), timeZone = DEFAULT_TIMEZONE) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
};

export const addDaysToDateKey = (dateKey, days) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return [
    next.getUTCFullYear(),
    String(next.getUTCMonth() + 1).padStart(2, "0"),
    String(next.getUTCDate()).padStart(2, "0"),
  ].join("-");
};

export const getMonthKey = (dateKey) => dateKey.slice(0, 7); // YYYY-MM

export const getLastNMonthKeys = (count, fromDate = new Date(), timeZone = DEFAULT_TIMEZONE) => {
  const currentDateKey = getDateKeyInTimeZone(fromDate, timeZone);
  const [yearStr, monthStr] = currentDateKey.split("-");
  let year = Number(yearStr);
  let month = Number(monthStr); // 1-12

  const months = [];
  for (let i = 0; i < count; i += 1) {
    const m = month - i;
    // normalize
    const d = new Date(Date.UTC(year, m - 1, 1));
    const y = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    months.push(`${y}-${mm}`);
  }
  return months.reverse();
};

export const getDaysInCalendarMonth = (monthKey) => {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

export const monthLabel = (monthKey) => {
  const [year, month] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, 1));
  return d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
};

export const isValidMonthKey = (monthKey) => {
  if (typeof monthKey !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) return false;
  const [year, month] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, 1));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1;
};

export const getWeekdayLabel = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleString("en-US", { weekday: "short", timeZone: "UTC" });
};
