import { getWeekdayLabel } from "./date.js";

const MEAL_SLOTS = ["breakfast", "lunch", "dinner"];
const roomCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const invalidInput = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const isValidDateKey = (dateKey) => {
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
};

export const validateEditableMealDate = (dateKey, todayKey) => {
  if (!isValidDateKey(dateKey)) throw invalidInput("Invalid date. Use YYYY-MM-DD.");
  if (dateKey.slice(0, 7) !== todayKey.slice(0, 7) || dateKey > todayKey) {
    throw invalidInput("Only dates in the current month up to today can be edited.");
  }
  return dateKey;
};

const normalizeRiceQuantity = (value) => {
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw invalidInput("Rice quantity must be a positive number.");
  }
  const rounded = Math.round(quantity * 10000) / 10000;
  return Math.abs(rounded - (4 / 3)) <= 0.0001 ? 1.3333 : rounded;
};

export const normalizeManagerMealSlots = (slots) => {
  if (!slots || typeof slots !== "object" || Array.isArray(slots)) {
    throw invalidInput("Meal slots are required.");
  }

  return Object.fromEntries(MEAL_SLOTS.map((slotName) => {
    const slot = slots[slotName];
    if (
      !slot
      || typeof slot.meal !== "boolean"
      || typeof slot.rice !== "boolean"
    ) {
      throw invalidInput(`Invalid ${slotName} meal selection.`);
    }
    if (slot.rice && !slot.meal) {
      throw invalidInput(`${slotName} rice cannot be enabled without a meal.`);
    }
    const mealCount = slot.meal
      ? slot.mealCount === undefined
        ? 1
        : slot.mealCount
      : 0;
    if (!Number.isInteger(mealCount) || mealCount < 0 || (slot.meal && mealCount === 0)) {
      throw invalidInput(`Invalid ${slotName} meal count.`);
    }

    return [slotName, {
      status: "verified",
      mealCount,
      riceCount: slot.meal && slot.rice ? normalizeRiceQuantity(slot.riceCount) : 0,
    }];
  }));
};

export const normalizeManagerGuestQuantities = (guest) => {
  if (!guest || typeof guest !== "object" || Array.isArray(guest)) {
    throw invalidInput("Guest meal and rice quantities are required.");
  }

  const { mealCount, riceCount: rawRiceCount } = guest;
  if (typeof mealCount !== "number" || !Number.isInteger(mealCount) || mealCount < 0 || mealCount > 5) {
    throw invalidInput("Guest meals must be a whole number from zero to five.");
  }
  if (typeof rawRiceCount !== "number" || !Number.isFinite(rawRiceCount) || rawRiceCount < 0) {
    throw invalidInput("Guest rice quantity must be zero or a positive number.");
  }
  if (mealCount === 0 && rawRiceCount > 0) {
    throw invalidInput("Guest rice cannot be recorded without guest meals.");
  }

  return {
    guestMealCount: mealCount,
    guestRiceCount: rawRiceCount === 0 ? 0 : normalizeRiceQuantity(rawRiceCount),
  };
};

const readStoredSlot = (slot) => {
  const verified = slot?.status === "verified";
  return {
    status: verified ? "verified" : "not_recorded",
    mealCount: verified && Number.isFinite(slot.mealCount) ? slot.mealCount : 0,
    riceCount: verified && Number.isFinite(slot.riceCount) ? slot.riceCount : 0,
  };
};

export const buildManagerDailyMealRecordsView = ({ members, records, date }) => {
  const recordByUser = new Map(
    records.map((record) => [String(record.user?._id || record.user), record])
  );
  const rows = members.map((member) => {
    const record = recordByUser.get(String(member._id));
    const guestMealCount = Number.isFinite(record?.guestMealCount)
      ? record.guestMealCount
      : null;
    const guestRiceCount = Number.isFinite(record?.guestRiceCount)
      ? record.guestRiceCount
      : null;
    const slots = Object.fromEntries(
      MEAL_SLOTS.map((slotName) => [slotName, readStoredSlot(record?.[slotName])])
    );
    const verifiedSlotCount = MEAL_SLOTS.filter(
      (slotName) => slots[slotName].status === "verified"
    ).length;
    const totals = MEAL_SLOTS.reduce((sum, slotName) => ({
      meals: sum.meals + slots[slotName].mealCount,
      rice: sum.rice + slots[slotName].riceCount,
    }), { meals: 0, rice: 0 });

    return {
      hasRecord: Boolean(record),
      memberId: member.memberId,
      name: member.name,
      block: member.block,
      room: member.room,
      profileImage: member.profileImage,
      slots,
      guestMealCount,
      guestRiceCount,
      status: verifiedSlotCount === MEAL_SLOTS.length
        ? "verified"
        : verifiedSlotCount > 0
          ? "partial"
          : "not_recorded",
      totals: verifiedSlotCount > 0
        ? {
          meals: totals.meals + (guestMealCount || 0),
          rice: totals.rice + (guestRiceCount || 0),
        }
        : { meals: null, rice: null },
    };
  });

  rows.sort((left, right) => (
    left.block.localeCompare(right.block)
    || roomCollator.compare(left.room || "", right.room || "")
    || roomCollator.compare(left.memberId || "", right.memberId || "")
  ));

  return {
    date,
    weekday: getWeekdayLabel(date),
    members: rows,
    blocks: ["A", "B"].map((block) => ({
      block,
      members: rows.filter((member) => member.block === block),
    })),
  };
};
