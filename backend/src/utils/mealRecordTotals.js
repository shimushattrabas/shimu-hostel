export const MEAL_RECORD_SLOTS = ["breakfast", "lunch", "dinner"];

export const getVerifiedMealSlot = (slot) => {
  if (slot?.status !== "verified") return null;
  return {
    meals: typeof slot.mealCount === "number" ? slot.mealCount : 0,
    rice: typeof slot.riceCount === "number" ? slot.riceCount : 0,
  };
};

export const summarizePersonalMealRecord = (record) => {
  const slots = Object.fromEntries(MEAL_RECORD_SLOTS.map((slotName) => {
    const slot = getVerifiedMealSlot(record?.[slotName]);
    return [slotName, slot
      ? { status: "verified", mealCount: slot.meals, riceCount: slot.rice }
      : { status: "not_recorded", mealCount: null, riceCount: null }];
  }));
  const verified = MEAL_RECORD_SLOTS.map((slotName) => getVerifiedMealSlot(record?.[slotName])).filter(Boolean);
  const totals = verified.reduce((sum, slot) => ({
    meals: sum.meals + slot.meals,
    rice: sum.rice + slot.rice,
  }), { meals: 0, rice: 0 });

  return {
    slots,
    verifiedSlotCount: verified.length,
    hasVerifiedRecord: verified.length > 0,
    totals,
  };
};

export const summarizePersonalMealRecords = (records, startDate, endDate) => {
  let verifiedSlotCount = 0;
  let meals = 0;
  let rice = 0;
  const seenRecords = new Set();

  for (const record of records) {
    if (typeof record?.date !== "string" || record.date < startDate || record.date > endDate) continue;
    const recordKey = record._id
      ? `id:${String(record._id)}`
      : `user-date:${String(record.user || "")}:${record.date}`;
    if (seenRecords.has(recordKey)) continue;
    seenRecords.add(recordKey);
    const summary = summarizePersonalMealRecord(record);
    verifiedSlotCount += summary.verifiedSlotCount;
    meals += summary.totals.meals;
    rice += summary.totals.rice;
  }

  return {
    verifiedSlotCount,
    meals,
    rice,
  };
};
