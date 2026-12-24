import MonthlyBasicOverview from "../models/MonthlyBasicOverview.js";
import User from "../models/User.js";
import MealRecord from "../models/MealRecord.js";
import DepositRecord from "../models/DepositRecord.js";
import RiceContribution from "../models/RiceContribution.js";
import MealExpense from "../models/MealExpense.js";
import MealMarket from "../models/MealMarket.js";
import MealCheckIn from "../models/MealCheckIn.js";
import NextMonthBilling from "../models/NextMonthBilling.js";
import { getDateKeyInTimeZone, getAppTimeZone, getDaysInCalendarMonth } from "../utils/date.js";
import { hasManagerAccess } from "../utils/managerAccess.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";

const BLOCKS = ["A", "B"];

const overviewError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const ensureManagerAccess = (account) => {
  if (!hasManagerAccess(account) && !(account?.role === "admin")) {
    throw overviewError("Manager responsibility required.", 403);
  }
};

const getMonthBounds = (month) => ({
  start: `${month}-01`,
  end: `${month}-${String(getDaysInCalendarMonth(month)).padStart(2, "0")}`,
});

const getCurrentAndNextMonth = (now) => {
  const current = getDateKeyInTimeZone(now, getAppTimeZone()).slice(0, 7);
  const [year, month] = current.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
  return { current, next };
};

const toMinorUnits = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100);
};

const fromMinorUnits = (units) => Math.round(units) / 100;

const sumMealRecords = (records) => {
  let mealCount = 0;
  let riceConsumed = 0;
  for (const record of records) {
    for (const slotName of ["breakfast", "lunch", "dinner"]) {
      const slot = record[slotName];
      if (slot?.status === "verified") {
        mealCount += Number(slot.mealCount || 0);
        riceConsumed += Number(slot.riceCount || 0);
      }
    }
  }
  return { mealCount, riceConsumed: Math.round(riceConsumed * 10000) / 10000 };
};

export const getMonthlyBasicOverview = async ({
  account,
  now = new Date(),
  UserModel = User,
  MealRecordModel = MealRecord,
  DepositModel = DepositRecord,
  RiceContributionModel = RiceContribution,
  MealExpenseModel = MealExpense,
  MealMarketModel = MealMarket,
  MealCheckInModel = MealCheckIn,
  BillingModel = NextMonthBilling,
  OverviewModel = MonthlyBasicOverview,
}) => {
  ensureManagerAccess(account);
  const { current: month, next: nextMonth } = getCurrentAndNextMonth(now);
  const { start, end } = getMonthBounds(month);
  const isDemo = Boolean(account.isDemo);

  const [members, mealRecords, deposits, riceContributions, mealExpenses, mealMarkets, nextBillings, checkIns, published] =
    await Promise.all([
      UserModel.find({ status: "active", isDemo, block: { $in: BLOCKS } })
        .select("_id memberId name block room profileImage updatedAt monthlyRent")
        .lean(),
      MealRecordModel.find({ isDemo, date: { $gte: start, $lte: end } })
        .select("user date breakfast lunch dinner")
        .lean(),
      DepositModel.find({ isDemo, date: { $gte: start, $lte: end } })
        .select("user amount")
        .lean(),
      RiceContributionModel.find({ isDemo, date: { $gte: start, $lte: end } })
        .select("member quantity")
        .lean(),
      MealExpenseModel.find({ isDemo, date: { $gte: start, $lte: end } })
        .select("cashAmount creditAmount")
        .lean(),
      MealMarketModel.find({ isDemo, date: { $gte: start, $lte: end } })
        .select("items")
        .lean(),
      BillingModel.find({ billingMonth: nextMonth, isDemo })
        .select("member wifiAmount electricityAmount gasAmount khalaAmount otherAmount feastMealAmount minimumMealCount")
        .lean(),
      MealCheckInModel.find({
        isDemo,
        date: end,
        mealSlot: "dinner",
        block: { $in: BLOCKS },
      }).select("block status").lean(),
      OverviewModel.findOne({ month, isDemo }).lean(),
    ]);

  const mealExpenseMinor = mealExpenses.reduce(
    (sum, expense) => sum + toMinorUnits(expense.cashAmount) + toMinorUnits(expense.creditAmount),
    0
  ) + mealMarkets.reduce((sum, market) => sum + market.items.reduce(
    (marketSum, item) => marketSum + toMinorUnits(item.cashAmount) + toMinorUnits(item.creditAmount),
    0
  ), 0);
  const mealRecordsByMember = new Map();
  for (const record of mealRecords) {
    const id = String(record.user);
    mealRecordsByMember.set(id, [...(mealRecordsByMember.get(id) || []), record]);
  }
  const depositsByMember = new Map();
  for (const deposit of deposits) {
    const id = String(deposit.user);
    depositsByMember.set(id, (depositsByMember.get(id) || 0) + toMinorUnits(deposit.amount));
  }
  const riceByMember = new Map();
  for (const contribution of riceContributions) {
    const id = String(contribution.member);
    const quantityUnits = Math.round(Number(contribution.quantity || 0) * 10000);
    riceByMember.set(id, (riceByMember.get(id) || 0) + quantityUnits);
  }

  const billingByMember = new Map(nextBillings.map((item) => [String(item.member), item]));
  let totalMealCount = 0;
  for (const member of members) {
    const id = String(member._id);
    const actualMealCount = sumMealRecords(mealRecordsByMember.get(id) || []).mealCount;
    const minimumMealCount = Number(billingByMember.get(id)?.minimumMealCount || 0);
    totalMealCount += Math.max(actualMealCount, minimumMealCount);
  }
  const mealExpenseTotal = fromMinorUnits(mealExpenseMinor);
  const mealRateMinor = totalMealCount > 0
    ? Math.round(mealExpenseMinor / totalMealCount)
    : 0;
  const mealRate = fromMinorUnits(mealRateMinor);

  const memberRows = members.map((member) => {
    const id = String(member._id);
    const mealTotals = sumMealRecords(mealRecordsByMember.get(id) || []);
    const billing = billingByMember.get(id);
    const minimumMealCount = Number(billing?.minimumMealCount || 0);
    const countedMealCount = Math.max(mealTotals.mealCount, minimumMealCount);
    const mealCostMinor = mealRateMinor * countedMealCount;
    const minimumMealPaymentMinor = mealRateMinor * countedMealCount;
    const mealDepositMinor = depositsByMember.get(id) || 0;
    const mealBalanceMinor = mealDepositMinor - mealCostMinor;
    const riceConsumedUnits = Math.round(mealTotals.riceConsumed * 10000);
    const riceDepositedUnits = riceByMember.get(id) || 0;
    const riceBalanceUnits = riceDepositedUnits - riceConsumedUnits;
    const rentMinor = toMinorUnits(member.monthlyRent);
    const additionalMinor = [
      billing?.wifiAmount,
      billing?.electricityAmount,
      billing?.gasAmount,
      billing?.khalaAmount,
      billing?.otherAmount,
      billing?.feastMealAmount,
    ].reduce((sum, value) => sum + toMinorUnits(value), 0);
    const basicPaymentMinor =
      rentMinor +
      additionalMinor +
      minimumMealPaymentMinor -
      mealBalanceMinor;

    return {
      member: member._id,
      memberIdSnapshot: member.memberId,
      nameSnapshot: member.name,
      block: member.block,
      roomSnapshot: member.room || "",
      profileImageSnapshot: resolveStoredImagePath(
        member.profileImage || "",
        member.updatedAt ? String(new Date(member.updatedAt).getTime()) : ""
      ),
      houseRent: fromMinorUnits(rentMinor),
      wifiAmount: fromMinorUnits(toMinorUnits(billing?.wifiAmount)),
      electricityAmount: fromMinorUnits(toMinorUnits(billing?.electricityAmount)),
      gasAmount: fromMinorUnits(toMinorUnits(billing?.gasAmount)),
      khalaAmount: fromMinorUnits(toMinorUnits(billing?.khalaAmount)),
      otherAmount: fromMinorUnits(toMinorUnits(billing?.otherAmount)),
      feastMealAmount: fromMinorUnits(toMinorUnits(billing?.feastMealAmount)),
      minimumMealCount,
      countedMealCount,
      mealRate,
      mealCount: mealTotals.mealCount,
      mealCost: fromMinorUnits(mealCostMinor),
      minimumMealPayment: fromMinorUnits(minimumMealPaymentMinor),
      mealDeposit: fromMinorUnits(mealDepositMinor),
      mealBalance: fromMinorUnits(mealBalanceMinor),
      riceConsumed: riceConsumedUnits / 10000,
      riceDeposited: riceDepositedUnits / 10000,
      riceBalance: riceBalanceUnits / 10000,
      basicPayment: fromMinorUnits(basicPaymentMinor),
    };
  }).sort((a, b) => (
    a.block.localeCompare(b.block) ||
    a.roomSnapshot.localeCompare(b.roomSnapshot, undefined, { numeric: true }) ||
    a.nameSnapshot.localeCompare(b.nameSnapshot)
  ));

  const confirmedBlocks = new Set(checkIns.filter((item) => item.status === "confirmed").map((item) => item.block));
  const missingPublishBlocks = BLOCKS.filter((block) => !confirmedBlocks.has(block));
  const canPublish = missingPublishBlocks.length === 0;

  return {
    success: true,
    month,
    nextMonth,
    monthEnd: end,
    mealExpenseTotal,
    totalMealCount,
    mealRate,
    canPublish,
    missingPublishBlocks,
    published: Boolean(published?.published),
    publishedAt: published?.publishedAt || null,
    members: memberRows,
  };
};

export const publishMonthlyBasicOverview = async (params) => {
  const preview = await getMonthlyBasicOverview(params);
  if (!preview.canPublish) {
    throw overviewError(`Publishing is available after dinner check-in is confirmed for ${preview.missingPublishBlocks.join(" and ")}.`);
  }
  const { account, OverviewModel = MonthlyBasicOverview } = params;
  const saved = await OverviewModel.findOneAndUpdate(
      { month: preview.month, isDemo: Boolean(account.isDemo) },
      {
        $set: {
          nextMonth: preview.nextMonth,
          published: true,
          publishedAt: new Date(),
          publishedBy: account._id,
          mealExpenseTotal: preview.mealExpenseTotal,
          totalMealCount: preview.totalMealCount,
          mealRate: preview.mealRate,
          members: preview.members,
        },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
  return { success: true, published: true, month: preview.month, overview: saved };
};

export const getPublishedMonthlyOverviewForMember = async ({
  account,
  now = new Date(),
  OverviewModel = MonthlyBasicOverview,
}) => {
  if (!account?.user?._id) throw overviewError("Member profile required.", 403);
  const { current } = getCurrentAndNextMonth(now);
  const published = await OverviewModel.findOne({
    month: current,
    isDemo: Boolean(account.isDemo),
    published: true,
  }).lean();
  if (!published) throw overviewError("Monthly basic payment overview is not published yet.", 404);
  const member = published.members.find((row) => String(row.member) === String(account.user._id));
  if (!member) throw overviewError("Your monthly overview is unavailable.", 404);
  return {
    success: true,
    month: published.month,
    publishedAt: published.publishedAt,
    member,
  };
};
