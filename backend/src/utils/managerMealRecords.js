import { getDaysInCalendarMonth, getWeekdayLabel } from "./date.js";

const MEAL_SLOTS = ["breakfast", "lunch", "dinner"];
const roomCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const getVerifiedSlot = (slot) => (
  slot?.status === "verified"
    ? {
        meals: typeof slot.mealCount === "number" ? slot.mealCount : 0,
        rice: typeof slot.riceCount === "number" ? slot.riceCount : 0,
      }
    : null
);

const summarize = (hasValues, meals, rice) => ({
  totalMeals: hasValues ? meals : null,
  totalRice: hasValues ? rice : null,
});

export const buildManagerMealRecordsView = ({
  members,
  records,
  monthKey,
  currentMonthKey,
  todayKey,
  blockOrder,
}) => {
  const daysInMonth = getDaysInCalendarMonth(monthKey);
  const expectedEnd = monthKey === currentMonthKey
    ? todayKey
    : `${monthKey}-${String(daysInMonth).padStart(2, "0")}`;
  const recordsByMemberDate = new Map(
    records.map((record) => [`${String(record.user)}:${record.date}`, record])
  );
  const orderedBlocks = blockOrder.filter((block) => block === "A" || block === "B");
  const priority = [...new Set([...orderedBlocks, "A", "B"])];

  const rows = members.map((member) => {
    let verifiedSlotCount = 0;
    let knownDayCount = 0;
    let mealsTotal = 0;
    let riceTotal = 0;
    let guestMealsTotal = 0;
    let guestRiceTotal = 0;
    let guestMealValueCount = 0;
    let guestRiceValueCount = 0;
    const days = [];

    for (let dayNumber = 1; dayNumber <= daysInMonth; dayNumber += 1) {
      const date = `${monthKey}-${String(dayNumber).padStart(2, "0")}`;
      const expected = date <= expectedEnd;
      const record = expected
        ? recordsByMemberDate.get(`${String(member._id)}:${date}`) || null
        : null;
      const verifiedSlots = MEAL_SLOTS
        .map((slotName) => getVerifiedSlot(record?.[slotName]))
        .filter(Boolean);
      const dayMeals = verifiedSlots.reduce((total, slot) => total + slot.meals, 0);
      const dayRice = verifiedSlots.reduce((total, slot) => total + slot.rice, 0);
      const dayVerifiedSlotCount = verifiedSlots.length;
      const guestMeals = Number.isFinite(record?.guestMealCount) ? record.guestMealCount : null;
      const guestRice = Number.isFinite(record?.guestRiceCount) ? record.guestRiceCount : null;
      const dayMealsWithGuests = dayMeals + (guestMeals || 0);
      const dayRiceWithGuests = dayRice + (guestRice || 0);
      const hasKnownDayValues = dayVerifiedSlotCount > 0;

      if (expected) {
        verifiedSlotCount += dayVerifiedSlotCount;
        if (hasKnownDayValues) {
          knownDayCount += 1;
          mealsTotal += dayMealsWithGuests;
          riceTotal += dayRiceWithGuests;
        }
        if (guestMeals !== null) {
          guestMealsTotal += guestMeals;
          guestMealValueCount += 1;
        }
        if (guestRice !== null) {
          guestRiceTotal += guestRice;
          guestRiceValueCount += 1;
        }
      }

      days.push({
        date,
        dayNumber,
        weekday: getWeekdayLabel(date),
        isFutureDate: !expected,
        status: dayVerifiedSlotCount === MEAL_SLOTS.length
          ? "verified"
          : dayVerifiedSlotCount > 0
            ? "partial"
            : "not_recorded",
        hasMissingRecord: expected && dayVerifiedSlotCount < MEAL_SLOTS.length,
        meals: hasKnownDayValues && dayMealsWithGuests > 0 ? dayMealsWithGuests : null,
        rice: hasKnownDayValues && dayRiceWithGuests > 0 ? dayRiceWithGuests : null,
        guestMeals,
        guestRice,
      });
    }

    return {
      memberId: member.memberId,
      name: member.name,
      block: member.block,
      room: member.room,
      profileImage: member.profileImage,
      days,
      knownDayCount,
      guestMealValueCount,
      guestRiceValueCount,
      totals: summarize(knownDayCount > 0, mealsTotal, riceTotal),
      guestMeals: guestMealValueCount > 0 ? guestMealsTotal : null,
      guestRice: guestRiceValueCount > 0 ? guestRiceTotal : null,
      verifiedSlotCount,
    };
  });

  rows.sort((left, right) => {
    const blockDifference = priority.indexOf(left.block) - priority.indexOf(right.block);
    if (blockDifference !== 0) return blockDifference;
    const roomDifference = roomCollator.compare(left.room || "", right.room || "");
    if (roomDifference !== 0) return roomDifference;
    const memberIdDifference = roomCollator.compare(left.memberId || "", right.memberId || "");
    return memberIdDifference || roomCollator.compare(left.name || "", right.name || "");
  });

  const blockSummaries = Object.fromEntries(["A", "B"].map((block) => {
    const blockRows = rows.filter((row) => row.block === block);
    const verifiedSlots = blockRows.reduce((total, row) => total + row.verifiedSlotCount, 0);
    const meals = blockRows.reduce((total, row) => total + (row.totals.totalMeals || 0), 0);
    const rice = blockRows.reduce((total, row) => total + (row.totals.totalRice || 0), 0);
    const guestMeals = blockRows.reduce((total, row) => total + (row.guestMeals || 0), 0);
    const guestRice = blockRows.reduce((total, row) => total + (row.guestRice || 0), 0);
    const knownDayCount = blockRows.reduce((total, row) => total + row.knownDayCount, 0);
    const guestMealValueCount = blockRows.reduce((total, row) => total + row.guestMealValueCount, 0);
    const guestRiceValueCount = blockRows.reduce((total, row) => total + row.guestRiceValueCount, 0);
    return [block, {
      ...summarize(knownDayCount > 0, meals, rice),
      guestMeals: guestMealValueCount > 0 ? guestMeals : null,
      guestRice: guestRiceValueCount > 0 ? guestRice : null,
      verifiedSlotCount: verifiedSlots,
    }];
  }));
  const verifiedSlots = rows.reduce((total, row) => total + row.verifiedSlotCount, 0);
  const meals = rows.reduce((total, row) => total + (row.totals.totalMeals || 0), 0);
  const rice = rows.reduce((total, row) => total + (row.totals.totalRice || 0), 0);
  const guestMeals = rows.reduce((total, row) => total + (row.guestMeals || 0), 0);
  const guestRice = rows.reduce((total, row) => total + (row.guestRice || 0), 0);
  const knownDayCount = rows.reduce((total, row) => total + row.knownDayCount, 0);
  const guestMealValueCount = rows.reduce((total, row) => total + row.guestMealValueCount, 0);
  const guestRiceValueCount = rows.reduce((total, row) => total + row.guestRiceValueCount, 0);

  return {
    daysInMonth,
    days: Array.from({ length: daysInMonth }, (_, index) => {
      const dayNumber = index + 1;
      const date = `${monthKey}-${String(dayNumber).padStart(2, "0")}`;
      return {
        date,
        dayNumber,
        weekday: getWeekdayLabel(date),
        isFutureDate: date > expectedEnd,
      };
    }),
    members: rows,
    summary: {
      overall: {
        ...summarize(knownDayCount > 0, meals, rice),
        guestMeals: guestMealValueCount > 0 ? guestMeals : null,
        guestRice: guestRiceValueCount > 0 ? guestRice : null,
        verifiedSlotCount: verifiedSlots,
      },
      blocks: blockSummaries,
    },
  };
};
