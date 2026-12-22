import mongoose from "mongoose";

import MealCreditPayment from "../models/MealCreditPayment.js";
import MealCreditPaymentLock from "../models/MealCreditPaymentLock.js";
import MealExpense, { MEAL_EXPENSE_CATEGORIES } from "../models/MealExpense.js";
import MealMarket from "../models/MealMarket.js";
import { hasManagerAccess } from "../utils/managerAccess.js";

const categoryLabels = {
  "raw-market": "Raw Market",
  "grocery-market": "Grocery Market",
  "fish-meat": "Fish and Meat",
  other: "Other Expenses",
};

const paymentError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const ensureManagerAccess = (account) => {
  if (
    !hasManagerAccess(account) &&
    !(account?.role === "admin" && (account.hasManagerResponsibilities || account.managedBlocks?.length))
  ) {
    throw paymentError("Manager responsibility required.", 403);
  }
};

const toMinorUnits = (value, label = "amount") => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(amount * 100)) {
    throw paymentError(`A stored ${label} is invalid.`, 500);
  }
  return Math.round(amount * 100);
};

const fromMinorUnits = (value) => Math.round(value) / 100;

const validatePayment = ({ category, date, amount, marketId }) => {
  if (!MEAL_EXPENSE_CATEGORIES.includes(category)) {
    throw paymentError("Choose a valid credit payment category.");
  }
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw paymentError("Choose a valid payment date.");
  }
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw paymentError("Choose a valid payment date.");
  }
  if (typeof amount === "string" && amount.trim() === "") {
    throw paymentError("Enter a positive payment amount in BDT.");
  }
  const numericAmount = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !Number.isFinite(numericAmount * 100)) {
    throw paymentError("Enter a positive payment amount in BDT.");
  }
  const scaledAmount = numericAmount * 100;
  const minorUnits = Math.round(scaledAmount);
  if (Math.abs(scaledAmount - minorUnits) > 1e-7) {
    throw paymentError("Enter an amount with no more than two decimal places.");
  }
  if (marketId && !mongoose.isObjectIdOrHexString(marketId)) {
    throw paymentError("Choose a valid market entry.");
  }
  return { category, date, amount: fromMinorUnits(minorUnits), minorUnits, marketId };
};

const validateIdempotencyKey = (value) => {
  if (typeof value !== "string" || value.trim().length < 8 || value.trim().length > 128) {
    throw paymentError("Refresh the payment form and try again.");
  }
  return value.trim();
};

const getCreditPurchases = async ({
  isDemo,
  ExpenseModel,
  MarketModel,
  session,
}) => {
  let expenseQuery = ExpenseModel.find({ isDemo }).select("category creditAmount");
  let marketQuery = MarketModel.find({ isDemo }).select("items");
  if (session) {
    expenseQuery = expenseQuery.session(session);
    marketQuery = marketQuery.session(session);
  }
  const [expenses, markets] = await Promise.all([expenseQuery.lean(), marketQuery.lean()]);
  const purchases = Object.fromEntries(MEAL_EXPENSE_CATEGORIES.map((category) => [category, 0]));
  for (const expense of expenses) {
    if (!Object.hasOwn(purchases, expense.category)) {
      throw paymentError("A stored meal expense category is invalid.", 500);
    }
    purchases[expense.category] += toMinorUnits(expense.creditAmount);
  }
  for (const market of markets) {
    for (const item of market.items) {
      if (!Object.hasOwn(purchases, item.category)) {
        throw paymentError("A stored market expense category is invalid.", 500);
      }
      purchases[item.category] += toMinorUnits(item.creditAmount);
    }
  }
  return { purchases, markets };
};

const getPayments = async ({ isDemo, PaymentModel, session }) => {
  let query = PaymentModel.find({ isDemo })
    .select("_id category date amount market createdBy idempotencyKey createdAt")
    .sort({ date: 1, createdAt: 1, _id: 1 });
  if (session) query = query.session(session);
  return query.lean();
};

const summarizeCredit = ({ purchases, payments }) => {
  const categories = Object.fromEntries(MEAL_EXPENSE_CATEGORIES.map((category) => [
    category,
    { category, label: categoryLabels[category], totalCredit: 0, totalPaid: 0, remaining: 0, payments: [] },
  ]));
  for (const category of MEAL_EXPENSE_CATEGORIES) {
    categories[category].totalCredit = fromMinorUnits(purchases[category] || 0);
  }

  const paymentTotals = Object.fromEntries(MEAL_EXPENSE_CATEGORIES.map((category) => [category, 0]));
  const orderedPayments = [...payments].sort((left, right) => (
    left.date.localeCompare(right.date) ||
    new Date(left.createdAt || 0) - new Date(right.createdAt || 0) ||
    String(left._id).localeCompare(String(right._id))
  ));
  for (const payment of orderedPayments) {
    const category = categories[payment.category];
    if (!category) throw paymentError("A stored payment category is invalid.", 500);
    paymentTotals[payment.category] += toMinorUnits(payment.amount, "payment amount");
    category.payments.push({
      id: String(payment._id),
      category: payment.category,
      date: payment.date,
      amount: payment.amount,
      marketId: payment.market ? String(payment.market) : null,
      createdAt: payment.createdAt,
      remainingAfterPayment: fromMinorUnits(Math.max(
        0,
        (purchases[payment.category] || 0) - paymentTotals[payment.category]
      )),
    });
  }

  let totalOutstandingMinor = 0;
  let totalPaidMinor = 0;
  for (const categoryId of MEAL_EXPENSE_CATEGORIES) {
    const category = categories[categoryId];
    category.totalPaid = fromMinorUnits(paymentTotals[categoryId]);
    category.remaining = fromMinorUnits(Math.max(
      0,
      (purchases[categoryId] || 0) - paymentTotals[categoryId]
    ));
    totalPaidMinor += paymentTotals[categoryId];
    totalOutstandingMinor += Math.max(0, (purchases[categoryId] || 0) - paymentTotals[categoryId]);
    category.payments.reverse();
  }
  return {
    categories,
    totalCredit: fromMinorUnits(Object.values(purchases).reduce((sum, amount) => sum + amount, 0)),
    totalPaid: fromMinorUnits(totalPaidMinor),
    totalOutstanding: fromMinorUnits(totalOutstandingMinor),
  };
};

export const getMealCreditPaymentSummary = async ({
  isDemo,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
}) => {
  const [{ purchases }, payments] = await Promise.all([
    getCreditPurchases({ isDemo, ExpenseModel, MarketModel }),
    getPayments({ isDemo, PaymentModel }),
  ]);
  return summarizeCredit({ purchases, payments });
};

export const getManagerMealCreditPaymentDashboard = async ({
  account,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
}) => {
  ensureManagerAccess(account);
  const summary = await getMealCreditPaymentSummary({
    isDemo: Boolean(account.isDemo),
    ExpenseModel,
    MarketModel,
    PaymentModel,
  });
  return {
    summary: {
      totalCredit: summary.totalCredit,
      totalPaid: summary.totalPaid,
      totalOutstanding: summary.totalOutstanding,
    },
    categories: summary.categories,
    payments: MEAL_EXPENSE_CATEGORIES.flatMap((category) => summary.categories[category].payments)
      .sort((left, right) => (
        right.date.localeCompare(left.date) ||
        String(right.createdAt || "").localeCompare(String(left.createdAt || ""))
      )),
  };
};

const checkPaymentMarket = async ({ marketId, category, isDemo, MarketModel, session }) => {
  if (!marketId) return;
  let query = MarketModel.findOne({ _id: marketId, isDemo }).select("items");
  if (session) query = query.session(session);
  const market = await query.lean();
  if (!market || !market.items.some((item) => item.category === category && item.creditAmount > 0)) {
    throw paymentError("This market has no credit purchase in the selected category.", 400);
  }
};

export const createManagerMealCreditPayment = async ({
  account,
  payment: rawPayment,
  idempotencyKey: rawIdempotencyKey,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
  LockModel = MealCreditPaymentLock,
  startSession = () => mongoose.startSession(),
  lockRetry = 0,
}) => {
  ensureManagerAccess(account);
  const payment = validatePayment(rawPayment || {});
  const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);
  const isDemo = Boolean(account.isDemo);
  const session = await startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const lockResult = await LockModel.updateOne(
        { isDemo },
        { $inc: { version: 1 } },
        { session, upsert: true, setDefaultsOnInsert: true }
      );
      if (!lockResult.matchedCount && !lockResult.upsertedCount) {
        throw paymentError("Unable to lock meal credit payments.", 500);
      }

      const existing = await PaymentModel.findOne({ isDemo, idempotencyKey }).session(session).lean();
      if (existing) {
        if (
          existing.category !== payment.category ||
          existing.date !== payment.date ||
          toMinorUnits(existing.amount) !== payment.minorUnits ||
          String(existing.market || "") !== String(payment.marketId || "")
        ) {
          throw paymentError("This payment request was already used. Refresh and try again.", 409);
        }
        result = { payment: existing, duplicate: true };
        return;
      }

      const [{ purchases }, payments] = await Promise.all([
        getCreditPurchases({ isDemo, ExpenseModel, MarketModel, session }),
        getPayments({ isDemo, PaymentModel, session }),
      ]);
      const totals = summarizeCredit({ purchases, payments });
      const categoryOutstanding = toMinorUnits(totals.categories[payment.category].remaining);
      if (payment.minorUnits > categoryOutstanding) {
        throw paymentError(
          `Payment exceeds the outstanding ${categoryLabels[payment.category]} credit of ${totals.categories[payment.category].remaining} BDT.`,
          400
        );
      }
      await checkPaymentMarket({
        marketId: payment.marketId,
        category: payment.category,
        isDemo,
        MarketModel,
        session,
      });

      const [created] = await PaymentModel.create([{
        category: payment.category,
        date: payment.date,
        amount: payment.amount,
        ...(payment.marketId ? { market: payment.marketId } : {}),
        createdBy: account._id,
        idempotencyKey,
        isDemo,
      }], { session });
      result = { payment: created, duplicate: false };
    });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await PaymentModel.findOne({ isDemo, idempotencyKey }).lean();
      if (existing) {
        if (
          existing.category !== payment.category ||
          existing.date !== payment.date ||
          toMinorUnits(existing.amount) !== payment.minorUnits ||
          String(existing.market || "") !== String(payment.marketId || "")
        ) {
          throw paymentError("This payment request was already used. Refresh and try again.", 409);
        }
        return { payment: existing, duplicate: true };
      }
      if (lockRetry < 1) {
        return createManagerMealCreditPayment({
          account,
          payment: rawPayment,
          idempotencyKey: rawIdempotencyKey,
          ExpenseModel,
          MarketModel,
          PaymentModel,
          LockModel,
          startSession,
          lockRetry: lockRetry + 1,
        });
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return result;
};

export const getManagerMealCreditPaymentHistory = async ({
  account,
  category,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
}) => {
  ensureManagerAccess(account);
  if (category && !MEAL_EXPENSE_CATEGORIES.includes(category)) {
    throw paymentError("Choose a valid credit payment category.");
  }
  const isDemo = Boolean(account.isDemo);
  const [{ purchases }, payments] = await Promise.all([
    getCreditPurchases({ isDemo, ExpenseModel, MarketModel }),
    getPayments({ isDemo, PaymentModel }),
  ]);
  const summary = summarizeCredit({ purchases, payments });
  return {
    summary: {
      totalCredit: summary.totalCredit,
      totalPaid: summary.totalPaid,
      totalOutstanding: summary.totalOutstanding,
    },
    categories: category
      ? { [category]: summary.categories[category] }
      : summary.categories,
    payments: category
      ? summary.categories[category].payments
      : MEAL_EXPENSE_CATEGORIES.flatMap((id) => summary.categories[id].payments)
        .sort((left, right) => (
          right.date.localeCompare(left.date) ||
          String(right.createdAt || "").localeCompare(String(left.createdAt || ""))
        )),
  };
};

export const getMealCreditPaymentOutflow = async ({
  isDemo,
  PaymentModel = MealCreditPayment,
  session,
}) => {
  let query = PaymentModel.find({ isDemo: Boolean(isDemo) }).select("amount");
  if (session) query = query.session(session);
  const payments = await query.lean();
  return fromMinorUnits(payments.reduce(
    (total, payment) => total + toMinorUnits(payment.amount, "payment amount"),
    0
  ));
};
