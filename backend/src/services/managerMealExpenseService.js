import mongoose from "mongoose";

import DepositRecord from "../models/DepositRecord.js";
import MealCreditPayment from "../models/MealCreditPayment.js";
import MealExpense, { MEAL_EXPENSE_CATEGORIES } from "../models/MealExpense.js";
import MealMarket from "../models/MealMarket.js";
import User from "../models/User.js";
import { hasManagerAccess } from "../utils/managerAccess.js";
import { getMealCreditPaymentOutflow } from "./managerMealCreditPaymentService.js";

const expenseError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const canManageMealExpenses = (account) => (
  hasManagerAccess(account) ||
  (
    account?.role === "admin" &&
    Boolean(account.hasManagerResponsibilities || account.managedBlocks?.length)
  )
);

const ensureManagerAccess = (account) => {
  if (!canManageMealExpenses(account)) {
    throw expenseError("Manager responsibility required.", 403);
  }
};

const toMinorUnits = (value, label = "expense") => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(amount * 100)) {
    throw expenseError(`A stored ${label} amount is invalid.`, 500);
  }
  return Math.round(amount * 100);
};

const fromMinorUnits = (value) => Math.round(value) / 100;

const validateAmount = (value, label) => {
  if (typeof value === "string" && value.trim() === "") {
    throw expenseError(`Enter a valid ${label} amount in BDT.`);
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(amount * 100)) {
    throw expenseError(`Enter a valid non-negative ${label} amount in BDT.`);
  }
  const scaledAmount = amount * 100;
  const minorUnits = Math.round(scaledAmount);
  if (Math.abs(scaledAmount - minorUnits) > 1e-7) {
    throw expenseError("Enter amounts with no more than two decimal places.");
  }
  return { amount: fromMinorUnits(minorUnits), minorUnits };
};

const validateExpense = ({ date, category, cashAmount, creditAmount }) => {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw expenseError("Choose a valid expense date.");
  }
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    throw expenseError("Choose a valid expense date.");
  }
  if (!MEAL_EXPENSE_CATEGORIES.includes(category)) {
    throw expenseError("Choose a valid meal expense category.");
  }
  const cash = validateAmount(cashAmount, "cash");
  const credit = validateAmount(creditAmount, "credit");
  if (cash.minorUnits + credit.minorUnits === 0) {
    throw expenseError("Enter a cash or credit amount greater than zero.");
  }
  return { date, category, cashAmount: cash.amount, creditAmount: credit.amount };
};

const validateObjectId = (value) => {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw expenseError("Invalid expense record.", 400);
  }
};

const validateIdempotencyKey = (value) => {
  if (typeof value !== "string" || value.trim().length < 8 || value.trim().length > 128) {
    throw expenseError("Refresh the expense form and try again.");
  }
  return value.trim();
};

const validateMarket = ({ date, title = "", items }) => {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw expenseError("Choose a valid market date.");
  }
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    throw expenseError("Choose a valid market date.");
  }
  if (typeof title !== "string" || title.trim().length > 120) {
    throw expenseError("Market note must be 120 characters or fewer.");
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 200) {
    throw expenseError("Add between 1 and 200 market expense items.");
  }
  let totalMinor = 0;
  const validatedItems = items.map((item) => {
    if (!item || typeof item !== "object" || !MEAL_EXPENSE_CATEGORIES.includes(item.category)) {
      throw expenseError("Choose a valid market expense category.");
    }
    const cash = validateAmount(item.cashAmount, "cash");
    const credit = validateAmount(item.creditAmount, "credit");
    if (cash.minorUnits + credit.minorUnits === 0) {
      throw expenseError("Each market item must include a cash or credit amount.");
    }
    totalMinor += cash.minorUnits + credit.minorUnits;
    return {
      ...(item.id && mongoose.isObjectIdOrHexString(item.id) ? { _id: item.id } : {}),
      category: item.category,
      cashAmount: cash.amount,
      creditAmount: credit.amount,
    };
  });
  if (totalMinor <= 0) throw expenseError("Add a market expense greater than zero.");
  return { date, title: title.trim(), items: validatedItems };
};

const sumExpenses = (expenses, markets = []) => {
  const categories = Object.fromEntries(
    MEAL_EXPENSE_CATEGORIES.map((category) => [category, { cash: 0, credit: 0, total: 0 }])
  );
  let totalCashMinor = 0;
  let totalCreditMinor = 0;

  const addItem = (expense) => {
    const cashMinor = toMinorUnits(expense.cashAmount);
    const creditMinor = toMinorUnits(expense.creditAmount);
    const category = categories[expense.category];
    if (!category) throw expenseError("A stored meal expense category is invalid.", 500);
    category.cash += cashMinor;
    category.credit += creditMinor;
    category.total += cashMinor + creditMinor;
    totalCashMinor += cashMinor;
    totalCreditMinor += creditMinor;
  };

  for (const expense of expenses) {
    addItem(expense);
  }
  for (const market of markets) {
    for (const item of market.items) addItem(item);
  }

  for (const category of Object.values(categories)) {
    category.cash = fromMinorUnits(category.cash);
    category.credit = fromMinorUnits(category.credit);
    category.total = fromMinorUnits(category.total);
  }

  return {
    categories,
    totalCashExpenses: fromMinorUnits(totalCashMinor),
    totalCreditExpenses: fromMinorUnits(totalCreditMinor),
    totalMealExpenses: fromMinorUnits(totalCashMinor + totalCreditMinor),
  };
};

export const getManagerMealExpenseTotals = async ({
  isDemo,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
}) => {
  const [expenses, markets] = await Promise.all([
    ExpenseModel.find({ isDemo: Boolean(isDemo) })
      .select("category cashAmount creditAmount")
      .lean(),
    MarketModel.find({ isDemo: Boolean(isDemo) })
      .select("items")
      .lean(),
  ]);
  return sumExpenses(expenses, markets);
};

export const getMealExpenseDashboardData = async ({
  isDemo: demoMode,
  UserModel = User,
  DepositModel = DepositRecord,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
}) => {
  const isDemo = Boolean(demoMode);
  const members = await UserModel.find({
    status: "active",
    isDemo,
    block: { $in: ["A", "B"] },
  }).select("_id").lean();
  const memberIds = members.map(({ _id }) => _id);
  const deposits = memberIds.length
    ? await DepositModel.find({ user: { $in: memberIds }, isDemo })
      .select("amount")
      .lean()
    : [];
  const [expenses, markets] = await Promise.all([
    ExpenseModel.find({ isDemo })
      .select("_id date category cashAmount creditAmount createdAt updatedAt")
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .lean(),
    MarketModel.find({ isDemo })
      .select("_id date title items createdAt updatedAt")
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .lean(),
  ]);
  const totals = sumExpenses(expenses, markets);
  const totalDepositedMinor = deposits.reduce(
    (total, deposit) => total + toMinorUnits(deposit.amount, "deposit"),
    0
  );
  const creditPaymentsMinor = toMinorUnits(await getMealCreditPaymentOutflow({
    isDemo,
    PaymentModel,
  }));
  const marketsByDate = new Map();
  for (const expense of expenses) {
    const market = marketsByDate.get(expense.date) || {
      id: `legacy-${expense.date}`,
      date: expense.date,
      title: "Previous expense records",
      isLegacy: true,
      items: [],
    };
    market.items.push({
      id: String(expense._id),
      category: expense.category,
      cashAmount: expense.cashAmount,
      creditAmount: expense.creditAmount,
    });
    marketsByDate.set(expense.date, market);
  }
  const marketEntries = [
    ...markets.map((market) => ({
      id: String(market._id),
      date: market.date,
      title: market.title || "",
      isLegacy: false,
      items: market.items.map((item) => ({
        id: String(item._id),
        category: item.category,
        cashAmount: item.cashAmount,
        creditAmount: item.creditAmount,
      })),
      createdAt: market.createdAt,
      updatedAt: market.updatedAt,
    })),
    ...marketsByDate.values(),
  ].sort((left, right) => (
    right.date.localeCompare(left.date) ||
    String(right.createdAt || "").localeCompare(String(left.createdAt || ""))
  ));
  for (const market of marketEntries) {
    market.categories = Object.fromEntries(
      MEAL_EXPENSE_CATEGORIES.map((category) => [category, { cash: 0, credit: 0, total: 0, items: [] }])
    );
    for (const item of market.items) {
      const category = market.categories[item.category];
      category.cash += toMinorUnits(item.cashAmount);
      category.credit += toMinorUnits(item.creditAmount);
      category.total += toMinorUnits(item.cashAmount) + toMinorUnits(item.creditAmount);
      category.items.push(item);
    }
    for (const category of Object.values(market.categories)) {
      category.cash = fromMinorUnits(category.cash);
      category.credit = fromMinorUnits(category.credit);
      category.total = fromMinorUnits(category.total);
    }
    market.totalCashExpenses = fromMinorUnits(market.items.reduce(
      (total, item) => total + toMinorUnits(item.cashAmount),
      0
    ));
    market.totalCreditExpenses = fromMinorUnits(market.items.reduce(
      (total, item) => total + toMinorUnits(item.creditAmount),
      0
    ));
    market.totalAmount = fromMinorUnits(
      toMinorUnits(market.totalCashExpenses) + toMinorUnits(market.totalCreditExpenses)
    );
  }

  return {
    summary: {
      totalDeposited: fromMinorUnits(totalDepositedMinor),
      totalMealExpenses: totals.totalMealExpenses,
      totalCashExpenses: totals.totalCashExpenses,
      totalCreditExpenses: totals.totalCreditExpenses,
      currentMealBalance: fromMinorUnits(
        totalDepositedMinor -
          toMinorUnits(totals.totalCashExpenses) -
          creditPaymentsMinor
      ),
    },
    categories: totals.categories,
    markets: marketEntries,
    legacyExpenseCount: expenses.length,
  };
};

export const getManagerMealExpenseDashboard = async ({
  account,
  UserModel = User,
  DepositModel = DepositRecord,
  ExpenseModel = MealExpense,
  MarketModel = MealMarket,
  PaymentModel = MealCreditPayment,
}) => {
  ensureManagerAccess(account);
  return getMealExpenseDashboardData({
    isDemo: account.isDemo,
    UserModel,
    DepositModel,
    ExpenseModel,
    MarketModel,
    PaymentModel,
  });
};

export const createManagerMealMarket = async ({
  account,
  market: rawMarket,
  idempotencyKey: rawIdempotencyKey,
  MarketModel = MealMarket,
}) => {
  ensureManagerAccess(account);
  const market = validateMarket(rawMarket || {});
  const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);
  const isDemo = Boolean(account.isDemo);

  try {
    const [created] = await MarketModel.create([{
      ...market,
      isDemo,
      idempotencyKey,
    }]);
    return { market: created, duplicate: false };
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await MarketModel.findOne({ isDemo, idempotencyKey }).lean();
    if (!existing) throw error;
    const existingMarket = validateMarket(existing);
    const matches = existingMarket.date === market.date &&
      existingMarket.title === market.title &&
      existingMarket.items.length === market.items.length &&
      existingMarket.items.every((item, index) => (
        item.category === market.items[index].category &&
        toMinorUnits(item.cashAmount) === toMinorUnits(market.items[index].cashAmount) &&
        toMinorUnits(item.creditAmount) === toMinorUnits(market.items[index].creditAmount)
      ));
    if (!matches) {
      throw expenseError("This market request was already used. Refresh and try again.", 409);
    }
    return { market: existing, duplicate: true };
  }
};

export const updateManagerMealMarket = async ({
  account,
  marketId,
  market: rawMarket,
  MarketModel = MealMarket,
}) => {
  ensureManagerAccess(account);
  validateObjectId(marketId);
  const market = validateMarket(rawMarket || {});
  const updated = await MarketModel.findOneAndUpdate(
    { _id: marketId, isDemo: Boolean(account.isDemo) },
    { $set: market },
    { new: true, runValidators: true }
  ).lean();
  if (!updated) throw expenseError("Market entry not found.", 404);
  return updated;
};

export const deleteManagerMealMarket = async ({
  account,
  marketId,
  MarketModel = MealMarket,
}) => {
  ensureManagerAccess(account);
  validateObjectId(marketId);
  const deleted = await MarketModel.findOneAndDelete({
    _id: marketId,
    isDemo: Boolean(account.isDemo),
  }).lean();
  if (!deleted) throw expenseError("Market entry not found.", 404);
  return deleted;
};

export const createManagerMealExpense = async ({
  account,
  expense: rawExpense,
  idempotencyKey: rawIdempotencyKey,
  ExpenseModel = MealExpense,
}) => {
  ensureManagerAccess(account);
  const expense = validateExpense(rawExpense || {});
  const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);
  const isDemo = Boolean(account.isDemo);

  try {
    const [created] = await ExpenseModel.create([{
      ...expense,
      isDemo,
      idempotencyKey,
    }]);
    return { expense: created, duplicate: false };
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await ExpenseModel.findOne({ isDemo, idempotencyKey }).lean();
    if (!existing) throw error;
    const existingExpense = validateExpense(existing);
    if (
      existingExpense.date !== expense.date ||
      existingExpense.category !== expense.category ||
      toMinorUnits(existingExpense.cashAmount) !== toMinorUnits(expense.cashAmount) ||
      toMinorUnits(existingExpense.creditAmount) !== toMinorUnits(expense.creditAmount)
    ) {
      throw expenseError("This expense request was already used. Refresh and try again.", 409);
    }
    return { expense: existing, duplicate: true };
  }
};

export const updateManagerMealExpense = async ({
  account,
  expenseId,
  expense: rawExpense,
  ExpenseModel = MealExpense,
}) => {
  ensureManagerAccess(account);
  validateObjectId(expenseId);
  const expense = validateExpense(rawExpense || {});
  const updated = await ExpenseModel.findOneAndUpdate(
    { _id: expenseId, isDemo: Boolean(account.isDemo) },
    { $set: expense },
    { new: true, runValidators: true }
  ).lean();
  if (!updated) throw expenseError("Meal expense not found.", 404);
  return updated;
};

export const deleteManagerMealExpense = async ({
  account,
  expenseId,
  ExpenseModel = MealExpense,
}) => {
  ensureManagerAccess(account);
  validateObjectId(expenseId);
  const deleted = await ExpenseModel.findOneAndDelete({
    _id: expenseId,
    isDemo: Boolean(account.isDemo),
  }).lean();
  if (!deleted) throw expenseError("Meal expense not found.", 404);
  return deleted;
};
