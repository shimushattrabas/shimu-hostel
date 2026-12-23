import mongoose from "mongoose";

import NextMonthBilling from "../models/NextMonthBilling.js";
import NextMonthGasDistribution from "../models/NextMonthGasDistribution.js";
import User from "../models/User.js";
import { getDateKeyInTimeZone } from "../utils/date.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";
import { hasManagerAccess } from "../utils/managerAccess.js";
const MAX_BILLING_MEMBERS = 500;
const BILLING_BLOCKS = ["A", "B"];
const CHARGE_FIELDS = ["wifiAmount", "electricityAmount", "gasAmount", "khalaAmount", "otherAmount", "feastMealAmount"];
const MINIMUM_MEAL_FIELD = "minimumMealCount";
const GAS_SCOPES = ["all", "blockA", "blockB", "selected"];
const GAS_METHODS = ["equal", "individual"];

const billingError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const assertAccess = (account) => {
  const allowed = hasManagerAccess(account) ||
    account?.role === "admin";
  if (!allowed) throw billingError("Manager responsibility required.", 403);
  return BILLING_BLOCKS;
};

const getNextMonthKey = (now) => {
  const currentMonth = getDateKeyInTimeZone(now).slice(0, 7);
  const [year, month] = currentMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
};

const validateBillingMonth = (month, now) => {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw billingError("Choose a valid billing month.");
  }
  const [year, monthNumber] = month.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, monthNumber - 1, 1));
  if (parsed.toISOString().slice(0, 7) !== month) {
    throw billingError("Choose a valid billing month.");
  }
  const nextMonth = getNextMonthKey(now);
  if (month !== nextMonth) {
    throw billingError(`Billing setup is available only for ${nextMonth}.`);
  }
  return month;
};

const validateAmount = (value, label) => {
  if (typeof value === "string" && value.trim() === "") {
    throw billingError(`Enter a valid ${label} amount in BDT.`);
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(amount * 100)) {
    throw billingError(`Enter a valid non-negative ${label} amount in BDT.`);
  }
  const scaled = amount * 100;
  const minorUnits = Math.round(scaled);
  if (Math.abs(scaled - minorUnits) > 1e-7) {
    throw billingError("Enter amounts with no more than two decimal places.");
  }
  return { amount: minorUnits / 100, minorUnits };
};

const validateMinimumMealCount = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    throw billingError("Enter a valid minimum meal count.");
  }
  const count = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw billingError("Minimum Meal must be a non-negative whole number.");
  }
  return count;
};

const validateGasPlan = (gasDistribution, allMembers, authorizedBlocks) => {
  if (!gasDistribution || typeof gasDistribution !== "object") {
    throw billingError("Gas distribution settings are required.");
  }
  const total = validateAmount(gasDistribution.totalAmount, "total gas bill");
  if (!GAS_SCOPES.includes(gasDistribution.scope)) {
    throw billingError("Choose a valid gas distribution scope.");
  }
  if (!GAS_METHODS.includes(gasDistribution.method)) {
    throw billingError("Choose a valid gas distribution method.");
  }
  if (!Array.isArray(gasDistribution.eligibleMemberIds)) {
    throw billingError("Choose eligible members for the gas bill.");
  }

  const ids = gasDistribution.eligibleMemberIds.map(String);
  if (ids.length > MAX_BILLING_MEMBERS || new Set(ids).size !== ids.length) {
    throw billingError("Gas eligible members contain duplicate or excessive entries.");
  }
  if (ids.some((id) => !mongoose.isObjectIdOrHexString(id))) {
    throw billingError("Choose valid members for the gas bill.");
  }

  const memberById = new Map(allMembers.map((member) => [String(member._id), member]));
  const expectedMembers = allMembers.filter((member) => {
    if (gasDistribution.scope === "blockA") return member.block === "A";
    if (gasDistribution.scope === "blockB") return member.block === "B";
    if (gasDistribution.scope === "selected") return ids.includes(String(member._id));
    return true;
  });
  if (gasDistribution.scope === "blockA" && !authorizedBlocks.includes("A")) {
    throw billingError("You are not assigned to Block A.", 403);
  }
  if (gasDistribution.scope === "blockB" && !authorizedBlocks.includes("B")) {
    throw billingError("You are not assigned to Block B.", 403);
  }
  if (expectedMembers.length !== ids.length ||
    expectedMembers.some((member) => !ids.includes(String(member._id)))) {
    throw billingError("Eligible members do not match the selected gas distribution scope.");
  }
  if (ids.some((id) => !memberById.has(id))) {
    throw billingError("Gas distribution includes a member outside your assigned blocks.", 403);
  }
  if (gasDistribution.scope === "selected" && ids.length === 0 && total.minorUnits > 0) {
    throw billingError("Select at least one member for the gas bill.");
  }

  return {
    totalAmount: total.amount,
    totalMinorUnits: total.minorUnits,
    scope: gasDistribution.scope,
    method: gasDistribution.method,
    eligibleMemberIds: ids,
  };
};

const buildBillingRecord = ({ input, member, account, billingMonth, isDemo }) => {
  if (!input || typeof input !== "object") {
    throw billingError("A member billing entry is invalid.");
  }
  const charges = Object.fromEntries(CHARGE_FIELDS.map((field) => [
    field,
    validateAmount(input[field] ?? 0, field.replace("Amount", "").replace(/([A-Z])/g, " $1").toLowerCase()),
  ]));
  const notes = input.notes ?? "";
  if (typeof notes !== "string" || notes.trim().length > 500) {
    throw billingError("Notes must be 500 characters or fewer.");
  }
  const totalMinorUnits = CHARGE_FIELDS.reduce((sum, field) => sum + charges[field].minorUnits, 0);
  const minimumMealCount = validateMinimumMealCount(input[MINIMUM_MEAL_FIELD] ?? 0);

  return {
    updateOne: {
      filter: { billingMonth, member: member._id, isDemo },
      update: {
        $set: {
          memberIdSnapshot: member.memberId,
          blockSnapshot: member.block,
          ...Object.fromEntries(CHARGE_FIELDS.map((field) => [field, charges[field].amount])),
          [MINIMUM_MEAL_FIELD]: minimumMealCount,
          totalAdditionalAmount: totalMinorUnits / 100,
          notes: notes.trim(),
          updatedBy: account._id,
        },
        $setOnInsert: {
          billingMonth,
          member: member._id,
          createdBy: account._id,
          isDemo,
        },
      },
      upsert: true,
    },
  };
};

export const distributeGasBill = ({ totalAmount, memberIds }) => {
  const total = validateAmount(totalAmount, "total gas bill");
  if (!Array.isArray(memberIds) || memberIds.length === 0) {
    if (total.minorUnits > 0) throw billingError("Select at least one member for the gas bill.");
    return [];
  }
  const baseShare = Math.floor(total.minorUnits / memberIds.length);
  const remainder = total.minorUnits % memberIds.length;
  return memberIds.map((memberId, index) => ({
    memberId: String(memberId),
    amount: (baseShare + (index < remainder ? 1 : 0)) / 100,
  }));
};

export const getNextMonthBilling = async ({
  account,
  billingMonth,
  now = new Date(),
  UserModel = User,
  BillingModel = NextMonthBilling,
  GasDistributionModel = NextMonthGasDistribution,
}) => {
  const authorizedBlocks = assertAccess(account);
  const selectedMonth = validateBillingMonth(billingMonth || getNextMonthKey(now), now);
  const memberQuery = {
    status: "active",
    block: { $in: authorizedBlocks },
    isDemo: Boolean(account.isDemo),
  };
  const [members, savedRecords, gasPlan] = await Promise.all([
    UserModel.find(memberQuery)
      .select("memberId name block room status profileImage updatedAt")
      .sort({ block: 1, room: 1, name: 1 })
      .lean(),
    BillingModel.find({ billingMonth: selectedMonth, isDemo: Boolean(account.isDemo) }).lean(),
    GasDistributionModel.findOne({
      billingMonth: selectedMonth,
      isDemo: Boolean(account.isDemo),
    }).lean(),
  ]);
  const recordsByMember = new Map(savedRecords.map((record) => [String(record.member), record]));
  const defaultEligible = members
    .filter((member) => {
      if (savedPlanScope(gasPlan) === "blockA") return member.block === "A";
      if (savedPlanScope(gasPlan) === "blockB") return member.block === "B";
      if (savedPlanScope(gasPlan) === "selected") {
        return (gasPlan?.eligibleMembers || []).some((id) => String(id) === String(member._id));
      }
      return true;
    })
    .map((member) => String(member._id));

  return {
    success: true,
    billingMonth: selectedMonth,
    currentMonth: getDateKeyInTimeZone(now).slice(0, 7),
    preparedBy: account.user?.name || (account.role === "admin" ? "Administrator" : "Manager"),
    authorizedBlocks,
    members: members.map((member) => {
      const saved = recordsByMember.get(String(member._id));
      return {
        id: String(member._id),
        memberId: member.memberId,
        name: member.name,
        block: member.block,
        room: member.room,
        profileImage: resolveStoredImagePath(member.profileImage || "", member.updatedAt?.toISOString?.() || ""),
        wifiAmount: saved?.wifiAmount ?? 0,
        electricityAmount: saved?.electricityAmount ?? 0,
        gasAmount: saved?.gasAmount ?? 0,
        khalaAmount: saved?.khalaAmount ?? 0,
        otherAmount: saved?.otherAmount ?? 0,
        feastMealAmount: saved?.feastMealAmount ?? 0,
        minimumMealCount: saved?.minimumMealCount ?? 0,
        totalAdditionalAmount: saved?.totalAdditionalAmount ?? 0,
        notes: saved?.notes ?? "",
      };
    }),
    gasDistribution: gasPlan
      ? {
        totalAmount: gasPlan.totalAmount,
        scope: gasPlan.scope,
        method: gasPlan.method,
        eligibleMemberIds: defaultEligible,
        savedEligibleMemberIds: (gasPlan.eligibleMembers || []).map(String),
      }
      : {
        totalAmount: 0,
        scope: "all",
        method: "equal",
        eligibleMemberIds: defaultEligible,
        savedEligibleMemberIds: defaultEligible,
      },
  };
};

const savedPlanScope = (gasPlan) => gasPlan?.scope || "all";

export const saveNextMonthBilling = async ({
  account,
  billingMonth,
  records,
  gasDistribution,
  now = new Date(),
  UserModel = User,
  BillingModel = NextMonthBilling,
  GasDistributionModel = NextMonthGasDistribution,
  startSession = () => mongoose.startSession(),
}) => {
  const authorizedBlocks = assertAccess(account);
  const selectedMonth = validateBillingMonth(billingMonth, now);
  if (!Array.isArray(records) || records.length > MAX_BILLING_MEMBERS) {
    throw billingError("Billing records must include between 0 and 500 members.");
  }
  const memberIds = records.map((record) => String(record?.memberId));
  if (new Set(memberIds).size !== memberIds.length) {
    throw billingError("Billing records contain duplicate members.");
  }
  if (memberIds.some((id) => !mongoose.isObjectIdOrHexString(id))) {
    throw billingError("Billing records contain an invalid member.");
  }

  const members = await UserModel.find({
    _id: { $in: memberIds },
    status: "active",
    block: { $in: authorizedBlocks },
    isDemo: Boolean(account.isDemo),
  }).select("memberId block").lean();
  if (members.length !== memberIds.length) {
    throw billingError("A member is no longer active or is outside your assigned blocks.", 403);
  }
  const membersById = new Map(members.map((member) => [String(member._id), member]));
  let plan = null;
  if (gasDistribution) {
    const currentMembers = await UserModel.find({
      status: "active",
      block: { $in: authorizedBlocks },
      isDemo: Boolean(account.isDemo),
    }).select("_id block").lean();
    plan = validateGasPlan(gasDistribution, currentMembers, authorizedBlocks);
  }

  const operations = records.map((input) => buildBillingRecord({
    input,
    member: membersById.get(String(input.memberId)),
    account,
    billingMonth: selectedMonth,
    isDemo: Boolean(account.isDemo),
  }));

  const session = await startSession();
  try {
    await session.withTransaction(async () => {
      if (operations.length) {
        await BillingModel.bulkWrite(operations, { session, ordered: true });
      }
      if (plan) {
        await GasDistributionModel.findOneAndUpdate(
          { billingMonth: selectedMonth, isDemo: Boolean(account.isDemo) },
          {
            $set: {
              totalAmount: plan.totalAmount,
              scope: plan.scope,
              method: plan.method,
              eligibleMembers: plan.eligibleMemberIds,
              updatedBy: account._id,
            },
            $setOnInsert: {
              billingMonth: selectedMonth,
              createdBy: account._id,
              isDemo: Boolean(account.isDemo),
            },
          },
          { upsert: true, new: true, session, runValidators: true }
        );
      }
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw billingError("Billing data was updated elsewhere. Reload and try again.", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return {
    success: true,
    billingMonth: selectedMonth,
    savedCount: records.length,
    totalAdditionalAmount: records.reduce((sum, record) => (
      sum + CHARGE_FIELDS.reduce((chargeSum, field) => (
        chargeSum + validateAmount(record[field] ?? 0, field).minorUnits
      ), 0)
    ), 0) / 100,
    gasTotalAmount: plan?.totalAmount ?? null,
  };
};
