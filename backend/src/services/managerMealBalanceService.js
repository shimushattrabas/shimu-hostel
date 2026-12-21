import mongoose from "mongoose";

import DepositRecord from "../models/DepositRecord.js";
import MealCreditPayment from "../models/MealCreditPayment.js";
import MealExpense from "../models/MealExpense.js";
import MealMarket from "../models/MealMarket.js";
import User from "../models/User.js";
import { getDateKeyInTimeZone } from "../utils/date.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";
import { hasManagerAccess } from "../utils/managerAccess.js";
import { getManagerMealExpenseTotals } from "./managerMealExpenseService.js";
import { getMealCreditPaymentOutflow } from "./managerMealCreditPaymentService.js";

const BUSINESS_TIME_ZONE = "Asia/Dhaka";
const roomCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const balanceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const canManageMealBalance = (account) => (
  hasManagerAccess(account) ||
  (
    account?.role === "admin" &&
    Boolean(account.hasManagerResponsibilities || account.managedBlocks?.length)
  )
);

const getMealBalancePriorityBlock = (account) => (
  ["A", "B"].includes(account?.managerAssignmentBlock)
    ? account.managerAssignmentBlock
    : (
      account?.managedBlocks?.find((block) => ["A", "B"].includes(block)) ||
      (["A", "B"].includes(account?.user?.block) ? account.user.block : "A")
    )
);

const getManagerScope = (account) => {
  if (!canManageMealBalance(account)) {
    throw balanceError("Manager responsibility required.", 403);
  }

  return {
    blocks: ["A", "B"],
    priorityBlock: getMealBalancePriorityBlock(account),
    isDemo: Boolean(account.isDemo),
  };
};

const toMinorUnits = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw balanceError("A stored deposit amount is invalid.", 500);
  }
  return Math.round(amount * 100);
};

const fromMinorUnits = (value) => Math.round(value) / 100;

const sumDepositsInMinorUnits = (deposits) => deposits.reduce(
  (total, deposit) => total + toMinorUnits(deposit.amount),
  0
);

export const validateDepositAmount = (value) => {
  const amount = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(amount) || amount <= 0) {
    throw balanceError("Enter a positive deposit amount in BDT.");
  }
  const scaledAmount = amount * 100;
  if (!Number.isFinite(scaledAmount)) {
    throw balanceError("Enter a valid deposit amount in BDT.");
  }
  const minorUnits = Math.round(scaledAmount);
  if (Math.abs(scaledAmount - minorUnits) > 1e-7) {
    throw balanceError("Enter an amount with no more than two decimal places.");
  }
  return { amount: fromMinorUnits(minorUnits), minorUnits };
};

const validateObjectId = (value, label) => {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw balanceError(`Invalid ${label}.`, 400);
  }
};

const getActiveMemberQuery = ({ memberId, scope }) => ({
  _id: memberId,
  status: "active",
  isDemo: scope.isDemo,
  block: { $in: scope.blocks },
});

const findActiveMember = async ({ memberId, scope, UserModel, session }) => {
  validateObjectId(memberId, "member");
  return UserModel.findOne(getActiveMemberQuery({ memberId, scope }))
    .select("_id memberId name block room profileImage coverImage updatedAt")
    .session(session)
    .lean();
};

const formatMemberProfile = (member) => ({
  id: String(member._id),
  memberId: member.memberId,
  name: member.name,
  block: member.block,
  room: member.room,
  profileImage: resolveStoredImagePath(
    member.profileImage || "",
    member.updatedAt ? String(new Date(member.updatedAt).getTime()) : ""
  ),
  coverImage: resolveStoredImagePath(
    member.coverImage || "",
    member.updatedAt ? String(new Date(member.updatedAt).getTime()) : ""
  ),
});

const getMemberDeposits = async ({ memberId, isDemo, DepositModel, session }) => {
  let query = DepositModel.find({ user: memberId, isDemo })
    .select("_id amount date createdAt")
    .sort({ date: -1, createdAt: -1, _id: -1 });
  if (session) query = query.session(session);
  return query.lean();
};

const getAllMemberDeposits = async ({ memberIds, isDemo, DepositModel }) => {
  if (memberIds.length === 0) return [];
  return DepositModel.find({ user: { $in: memberIds }, isDemo })
    .select("user amount date")
    .lean();
};

const sumMemberDeposits = (deposits) => fromMinorUnits(sumDepositsInMinorUnits(deposits));

export const getManagerMealBalanceOverview = async ({
  account,
  now = new Date(),
  UserModel = User,
  DepositModel = DepositRecord,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
}) => {
  const scope = getManagerScope(account);
  const members = await UserModel.find({
    status: "active",
    isDemo: scope.isDemo,
    block: { $in: scope.blocks },
  })
    .select("_id memberId name block room profileImage updatedAt")
    .lean();
  const deposits = await getAllMemberDeposits({
    memberIds: members.map((member) => member._id),
    isDemo: scope.isDemo,
    DepositModel,
  });
  const expenseTotals = await getManagerMealExpenseTotals({
    isDemo: scope.isDemo,
    ExpenseModel,
    MarketModel,
  });
  const cashExpensesMinor = toMinorUnits(expenseTotals.totalCashExpenses);
  const mealExpensesMinor = toMinorUnits(expenseTotals.totalMealExpenses);
  const creditPaymentsMinor = toMinorUnits(await getMealCreditPaymentOutflow({
    isDemo: scope.isDemo,
    PaymentModel,
  }));
  const totalsByMember = new Map();
  for (const deposit of deposits) {
    const key = String(deposit.user);
    totalsByMember.set(
      key,
      (totalsByMember.get(key) || 0) + toMinorUnits(deposit.amount)
    );
  }

  const membersByBlock = new Map(members.map((member) => [
    String(member._id),
    {
      ...formatMemberProfile(member),
      totalDeposited: fromMinorUnits(totalsByMember.get(String(member._id)) || 0),
      currentBalance: null,
    },
  ]));
  const blockOrder = scope.priorityBlock === "B" ? ["B", "A"] : ["A", "B"];
  const blocks = blockOrder
    .map((block) => ({
      block,
      members: [...membersByBlock.values()]
        .filter((member) => member.block === block)
        .sort((left, right) => (
          roomCollator.compare(left.room || "", right.room || "") ||
          roomCollator.compare(left.memberId || "", right.memberId || "") ||
          roomCollator.compare(left.name || "", right.name || "")
        )),
    }));
  const todayKey = getDateKeyInTimeZone(now, BUSINESS_TIME_ZONE);

  return {
    meta: {
      timeZone: BUSINESS_TIME_ZONE,
      currentMonth: todayKey.slice(0, 7),
      expenseTrackingAvailable: true,
    },
    summary: {
      totalDeposited: fromMinorUnits(sumDepositsInMinorUnits(deposits)),
      mealExpenses: fromMinorUnits(mealExpensesMinor),
      cashExpenses: fromMinorUnits(cashExpensesMinor),
      creditExpenses: fromMinorUnits(mealExpensesMinor - cashExpensesMinor),
      creditPaymentsPaid: fromMinorUnits(creditPaymentsMinor),
      remainingBalance: fromMinorUnits(
        sumDepositsInMinorUnits(deposits) - cashExpensesMinor - creditPaymentsMinor
      ),
    },
    blocks,
  };
};

export const getManagerMemberMealBalance = async ({
  account,
  memberId,
  now = new Date(),
  UserModel = User,
  DepositModel = DepositRecord,
}) => {
  const scope = getManagerScope(account);
  const member = await findActiveMember({ memberId, scope, UserModel });
  if (!member) throw balanceError("Active member not found in your manager scope.", 404);

  const deposits = await getMemberDeposits({
    memberId: member._id,
    isDemo: scope.isDemo,
    DepositModel,
  });
  const todayKey = getDateKeyInTimeZone(now, BUSINESS_TIME_ZONE);
  const currentMonth = todayKey.slice(0, 7);
  const monthlyDeposits = deposits.filter(
    (deposit) => deposit.date >= `${currentMonth}-01` && deposit.date <= todayKey
  );

  return {
    meta: {
      timeZone: BUSINESS_TIME_ZONE,
      currentMonth,
      expenseTrackingAvailable: false,
    },
    member: {
      ...formatMemberProfile(member),
      totalDeposited: sumMemberDeposits(deposits),
      currentBalance: null,
      monthlyDeposits: sumMemberDeposits(monthlyDeposits),
    },
    deposits: deposits.map((deposit) => ({
      id: String(deposit._id),
      amount: deposit.amount,
      date: deposit.date,
      createdAt: deposit.createdAt,
    })),
  };
};

const validateIdempotencyKey = (value) => {
  if (typeof value !== "string" || value.trim().length < 8 || value.trim().length > 128) {
    throw balanceError("Refresh the deposit form and try again.");
  }
  return value.trim();
};

const withDepositTransaction = async ({
  account,
  memberId,
  operation,
  UserModel,
  startSession,
}) => {
  const scope = getManagerScope(account);
  validateObjectId(memberId, "member");
  const session = await startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const memberQuery = getActiveMemberQuery({ memberId, scope });
      const member = await findActiveMember({ memberId, scope, UserModel, session });
      if (!member) throw balanceError("Active member not found in your manager scope.", 404);

      // Serialize each member's cap check so concurrent deposits cannot exceed the limit.
      const lockResult = await UserModel.updateOne(
        memberQuery,
        { $inc: { __v: 1 } },
        { session, timestamps: false }
      );
      if (!lockResult.matchedCount) {
        throw balanceError("Active member not found in your manager scope.", 404);
      }

      result = await operation({ member, scope, session });
    });
  } finally {
    await session.endSession();
  }

  return result;
};

const getDepositByIdempotencyKey = async ({
  memberId,
  isDemo,
  idempotencyKey,
  DepositModel,
  session,
}) => DepositModel.findOne({ user: memberId, isDemo, idempotencyKey })
  .session(session)
  .lean();

export const createManagerMemberDeposit = async ({
  account,
  memberId,
  amount: rawAmount,
  idempotencyKey: rawIdempotencyKey,
  now = new Date(),
  UserModel = User,
  DepositModel = DepositRecord,
  startSession = () => mongoose.startSession(),
}) => {
  const { amount, minorUnits } = validateDepositAmount(rawAmount);
  const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);

  try {
    return await withDepositTransaction({
      account,
      memberId,
      UserModel,
      startSession,
      operation: async ({ member, scope, session }) => {
        const existing = await getDepositByIdempotencyKey({
          memberId: member._id,
          isDemo: scope.isDemo,
          idempotencyKey,
          DepositModel,
          session,
        });
        if (existing) {
          if (toMinorUnits(existing.amount) !== minorUnits) {
            throw balanceError("This deposit request was already used. Refresh and try again.", 409);
          }
          return { deposit: existing, duplicate: true };
        }

        const [deposit] = await DepositModel.create([{
          user: member._id,
          amount,
          date: getDateKeyInTimeZone(now, BUSINESS_TIME_ZONE),
          isDemo: scope.isDemo,
          idempotencyKey,
        }], { session });
        return { deposit, duplicate: false };
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await DepositModel.findOne({
        user: memberId,
        isDemo: Boolean(account?.isDemo),
        idempotencyKey,
      }).lean();
      if (existing && toMinorUnits(existing.amount) === minorUnits) {
        return { deposit: existing, duplicate: true };
      }
      if (existing) {
        throw balanceError("This deposit request was already used. Refresh and try again.", 409);
      }
    }
    throw error;
  }
};

export const updateManagerMemberDeposit = async ({
  account,
  memberId,
  depositId,
  amount: rawAmount,
  UserModel = User,
  DepositModel = DepositRecord,
  startSession = () => mongoose.startSession(),
}) => {
  const { amount } = validateDepositAmount(rawAmount);
  validateObjectId(depositId, "deposit");

  return withDepositTransaction({
    account,
    memberId,
    UserModel,
    startSession,
    operation: async ({ member, scope, session }) => {
      const deposit = await DepositModel.findOne({
        _id: depositId,
        user: member._id,
        isDemo: scope.isDemo,
      }).session(session).lean();
      if (!deposit) throw balanceError("Deposit not found for this member.", 404);

      const updatedDeposit = await DepositModel.findOneAndUpdate(
        { _id: depositId, user: member._id, isDemo: scope.isDemo },
        { $set: { amount } },
        { new: true, runValidators: true, session }
      ).lean();
      if (!updatedDeposit) throw balanceError("Deposit not found for this member.", 404);
      return updatedDeposit;
    },
  });
};

export const deleteManagerMemberDeposit = async ({
  account,
  memberId,
  depositId,
  UserModel = User,
  DepositModel = DepositRecord,
  startSession = () => mongoose.startSession(),
}) => {
  validateObjectId(depositId, "deposit");
  return withDepositTransaction({
    account,
    memberId,
    UserModel,
    startSession,
    operation: async ({ member, scope, session }) => {
      const deposit = await DepositModel.findOneAndDelete({
        _id: depositId,
        user: member._id,
        isDemo: scope.isDemo,
      }).session(session).lean();
      if (!deposit) throw balanceError("Deposit not found for this member.", 404);
      return deposit;
    },
  });
};
