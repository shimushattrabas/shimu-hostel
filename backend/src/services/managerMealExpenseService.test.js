import assert from "node:assert/strict";
import test from "node:test";

import {
  createManagerMealExpense,
  createManagerMealMarket,
  deleteManagerMealExpense,
  deleteManagerMealMarket,
  getManagerMealExpenseDashboard,
  updateManagerMealMarket,
  updateManagerMealExpense,
} from "./managerMealExpenseService.js";
import {
  createManagerMealCreditPayment,
  getManagerMealCreditPaymentDashboard,
} from "./managerMealCreditPaymentService.js";

const USER_A = "00000000000000000000000a";
const ACCOUNT_A = "000000000000000000000001";
const EXPENSE_A = "000000000000000000000101";
const EXPENSE_B = "000000000000000000000102";

const manager = (isDemo = false) => ({
  _id: ACCOUNT_A,
  role: "manager",
  managerAssignmentStatus: "active",
  isDemo,
});

const makeQuery = (getValue) => {
  let sortFields = null;
  const query = {
    select() { return this; },
    session() { return this; },
    sort(fields) {
      sortFields = fields;
      return this;
    },
    async lean() {
      const value = getValue();
      if (!Array.isArray(value) || !sortFields) return value;
      return [...value].sort((left, right) => {
        for (const [field, direction] of Object.entries(sortFields)) {
          if (left[field] === right[field]) continue;
          return (left[field] < right[field] ? -1 : 1) * direction;
        }
        return 0;
      });
    },
  };
  return query;
};

const createModels = ({
  expenses = [],
  markets = [],
  deposits = [],
  members = [],
  payments = [],
} = {}) => {
  const state = {
    expenses: structuredClone(expenses),
    markets: structuredClone(markets),
    deposits: structuredClone(deposits),
    members: structuredClone(members),
    payments: structuredClone(payments),
  };
  const matchesExpense = (expense, filter) => (
    (!filter._id || expense._id === filter._id) &&
    (filter.isDemo === undefined || expense.isDemo === filter.isDemo) &&
    (!filter.idempotencyKey || expense.idempotencyKey === filter.idempotencyKey)
  );
  const ExpenseModel = {
    find(filter) {
      return makeQuery(() => state.expenses.filter((expense) => matchesExpense(expense, filter)));
    },
    findOne(filter) {
      return makeQuery(() => state.expenses.find((expense) => matchesExpense(expense, filter)) || null);
    },
    async create(docs) {
      const created = docs.map((doc) => {
        if (state.expenses.some((expense) => matchesExpense(expense, {
          isDemo: doc.isDemo,
          idempotencyKey: doc.idempotencyKey,
        }))) {
          const error = new Error("duplicate key");
          error.code = 11000;
          throw error;
        }
        const expense = { _id: EXPENSE_B, ...doc };
        state.expenses.push(expense);
        return expense;
      });
      return created;
    },
    findOneAndUpdate(filter, update) {
      const expense = state.expenses.find((entry) => matchesExpense(entry, filter));
      if (expense) Object.assign(expense, update.$set);
      return makeQuery(() => expense || null);
    },
    findOneAndDelete(filter) {
      const index = state.expenses.findIndex((entry) => matchesExpense(entry, filter));
      const [expense] = index < 0 ? [] : state.expenses.splice(index, 1);
      return makeQuery(() => expense || null);
    },
  };
  const matchesMarket = (market, filter) => (
    (!filter._id || market._id === filter._id) &&
    (filter.isDemo === undefined || market.isDemo === filter.isDemo) &&
    (!filter.idempotencyKey || market.idempotencyKey === filter.idempotencyKey)
  );
  const MarketModel = {
    find(filter) {
      return makeQuery(() => state.markets.filter((market) => matchesMarket(market, filter)));
    },
    findOne(filter) {
      return makeQuery(() => state.markets.find((market) => matchesMarket(market, filter)) || null);
    },
    async create(docs) {
      const created = docs.map((doc) => {
        if (state.markets.some((market) => matchesMarket(market, {
          isDemo: doc.isDemo,
          idempotencyKey: doc.idempotencyKey,
        }))) {
          const error = new Error("duplicate key");
          error.code = 11000;
          throw error;
        }
        const market = {
          _id: EXPENSE_B,
          ...doc,
          items: doc.items.map((item, index) => ({ _id: `item-${index}`, ...item })),
        };
        state.markets.push(market);
        return market;
      });
      return created;
    },
    findOneAndUpdate(filter, update) {
      const market = state.markets.find((entry) => matchesMarket(entry, filter));
      if (market) Object.assign(market, update.$set);
      return makeQuery(() => market || null);
    },
    findOneAndDelete(filter) {
      const index = state.markets.findIndex((entry) => matchesMarket(entry, filter));
      const [market] = index < 0 ? [] : state.markets.splice(index, 1);
      return makeQuery(() => market || null);
    },
  };
  const matchesPayment = (payment, filter) => (
    (filter.isDemo === undefined || payment.isDemo === filter.isDemo) &&
    (!filter._id || payment._id === filter._id) &&
    (!filter.idempotencyKey || payment.idempotencyKey === filter.idempotencyKey)
  );
  const PaymentModel = {
    find(filter) {
      return makeQuery(() => state.payments.filter((payment) => matchesPayment(payment, filter)));
    },
    findOne(filter) {
      return makeQuery(() => state.payments.find((payment) => matchesPayment(payment, filter)) || null);
    },
    async create(docs) {
      const created = docs.map((doc) => {
        if (state.payments.some((payment) => matchesPayment(payment, {
          isDemo: doc.isDemo,
          idempotencyKey: doc.idempotencyKey,
        }))) {
          const error = new Error("duplicate key");
          error.code = 11000;
          throw error;
        }
        const payment = { _id: "000000000000000000000201", createdAt: new Date(), ...doc };
        state.payments.push(payment);
        return payment;
      });
      return created;
    },
  };
  const LockModel = {
    async updateOne() {
      return { matchedCount: 1 };
    },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  const UserModel = {
    find(filter) {
      return makeQuery(() => state.members.filter((member) => (
        member.status === filter.status &&
        member.isDemo === filter.isDemo &&
        filter.block.$in.includes(member.block)
      )));
    },
  };
  const DepositModel = {
    find(filter) {
      return makeQuery(() => state.deposits.filter((deposit) => (
        filter.user.$in.some((id) => id === deposit.user) &&
        deposit.isDemo === filter.isDemo
      )));
    },
  };
  return {
    state,
    ExpenseModel,
    MarketModel,
    PaymentModel,
    LockModel,
    UserModel,
    DepositModel,
    startSession,
  };
};

const expense = (id, category, cashAmount, creditAmount, overrides = {}) => ({
  _id: id,
  date: "2026-12-21",
  category,
  cashAmount,
  creditAmount,
  isDemo: false,
  ...overrides,
});

const member = {
  _id: USER_A,
  status: "active",
  isDemo: false,
  block: "A",
};

test("dashboard totals expenses by category and subtracts cash, not credit, from deposits", async () => {
  const models = createModels({
    members: [member],
    deposits: [
      { user: USER_A, amount: 1000, isDemo: false },
      { user: USER_A, amount: 500.5, isDemo: false },
    ],
    expenses: [
      expense(EXPENSE_A, "raw-market", 125.5, 80),
      expense(EXPENSE_B, "fish-meat", 0, 40),
      expense("000000000000000000000103", "other", 20, 0, { isDemo: true }),
    ],
  });

  const result = await getManagerMealExpenseDashboard({
    account: manager(),
    ...models,
  });

  assert.deepEqual(result.summary, {
    totalDeposited: 1500.5,
    totalMealExpenses: 245.5,
    totalCashExpenses: 125.5,
    totalCreditExpenses: 120,
    currentMealBalance: 1375,
  });
  assert.deepEqual(result.categories["raw-market"], { cash: 125.5, credit: 80, total: 205.5 });
  assert.deepEqual(result.categories["fish-meat"], { cash: 0, credit: 40, total: 40 });
  assert.equal(result.categories.other.total, 0);
  assert.equal(result.markets.length, 1);
  assert.equal(result.markets[0].isLegacy, true);
});

test("dashboard combines old records by date and new market items without losing amounts", async () => {
  const models = createModels({
    members: [member],
    deposits: [{ user: USER_A, amount: 1000, isDemo: false }],
    expenses: [
      expense(EXPENSE_A, "raw-market", 10, 5),
      expense(EXPENSE_B, "fish-meat", 25, 0),
    ],
    markets: [{
      _id: "000000000000000000000104",
      date: "2026-12-20",
      title: "Friday market",
      isDemo: false,
      items: [
        { _id: "item-1", category: "raw-market", cashAmount: 100, creditAmount: 20 },
        { _id: "item-2", category: "grocery-market", cashAmount: 40, creditAmount: 0 },
      ],
    }],
  });
  const result = await getManagerMealExpenseDashboard({ account: manager(), ...models });

  assert.equal(result.summary.totalMealExpenses, 200);
  assert.equal(result.summary.totalCashExpenses, 175);
  assert.equal(result.summary.totalCreditExpenses, 25);
  assert.equal(result.summary.currentMealBalance, 825);
  assert.equal(result.categories["raw-market"].total, 135);
  assert.equal(result.categories["grocery-market"].total, 40);
  assert.equal(result.markets.length, 2);
  assert.equal(result.markets[0].isLegacy, true);
  assert.equal(result.markets[0].items.length, 2);
  assert.equal(result.markets[1].title, "Friday market");
  assert.equal(result.markets[1].categories["raw-market"].total, 120);
});

test("market entries validate and persist multiple categorized cash and credit items idempotently", async () => {
  const models = createModels();
  const market = {
    date: "2026-12-21",
    title: "Weekly shopping",
    items: [
      { category: "raw-market", cashAmount: 100, creditAmount: 10 },
      { category: "grocery-market", cashAmount: 20, creditAmount: 0 },
      { category: "fish-meat", cashAmount: 0, creditAmount: 30 },
      { category: "other", cashAmount: 5, creditAmount: 0 },
    ],
  };
  const create = (entry) => createManagerMealMarket({
    account: manager(),
    market: entry,
    idempotencyKey: "market-key-0001",
    MarketModel: models.MarketModel,
  });
  await assert.rejects(create({ ...market, date: "2026-02-31" }), { statusCode: 400 });
  await assert.rejects(create({ ...market, items: [] }), { statusCode: 400 });
  const saved = await create(market);
  const replay = await create(market);
  assert.equal(saved.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.equal(models.state.markets.length, 1);
  assert.equal(saved.market.items.length, 4);
  assert.equal(saved.market.title, "Weekly shopping");
  await assert.rejects(create({ ...market, title: "Changed" }), { statusCode: 409 });
});

test("market edits and deletion recalculate cash balance and preserve deposits", async () => {
  const models = createModels({
    members: [member],
    deposits: [{ user: USER_A, amount: 500, isDemo: false }],
    markets: [{
      _id: EXPENSE_A,
      date: "2026-12-20",
      title: "",
      isDemo: false,
      items: [{ _id: "item-1", category: "raw-market", cashAmount: 100, creditAmount: 25 }],
    }],
  });
  const edited = await updateManagerMealMarket({
    account: manager(),
    marketId: EXPENSE_A,
    market: {
      date: "2026-12-20",
      title: "Updated",
      items: [{ category: "raw-market", cashAmount: 40, creditAmount: 60 }],
    },
    MarketModel: models.MarketModel,
  });
  assert.equal(edited.title, "Updated");
  let dashboard = await getManagerMealExpenseDashboard({ account: manager(), ...models });
  assert.equal(dashboard.summary.totalMealExpenses, 100);
  assert.equal(dashboard.summary.currentMealBalance, 460);

  await deleteManagerMealMarket({
    account: manager(),
    marketId: EXPENSE_A,
    MarketModel: models.MarketModel,
  });
  dashboard = await getManagerMealExpenseDashboard({ account: manager(), ...models });
  assert.equal(dashboard.summary.totalMealExpenses, 0);
  assert.equal(dashboard.summary.currentMealBalance, 500);
});

test("credit payments are partial, idempotent, category-limited, and reduce only meal cash balance", async () => {
  const models = createModels({
    members: [member],
    deposits: [{ user: USER_A, amount: 200, isDemo: false }],
    expenses: [expense(EXPENSE_A, "raw-market", 5, 40)],
    markets: [{
      _id: "000000000000000000000104",
      date: "2026-12-20",
      title: "Market",
      isDemo: false,
      items: [{ _id: "item-1", category: "fish-meat", cashAmount: 0, creditAmount: 25 }],
    }],
  });
  const paymentInput = {
    category: "raw-market",
    date: "2026-12-21",
    amount: 10,
  };
  const create = (payment, key = "payment-key-0001") => createManagerMealCreditPayment({
    account: manager(),
    payment,
    idempotencyKey: key,
    ...models,
  });

  await assert.rejects(create({ ...paymentInput, amount: 0 }), { statusCode: 400 });
  await assert.rejects(create({ ...paymentInput, date: "2026-02-31" }), { statusCode: 400 });
  await assert.rejects(create({ ...paymentInput, amount: 40.01 }), { statusCode: 400 });
  await assert.rejects(create({ ...paymentInput, category: "rent" }), { statusCode: 400 });

  const saved = await create(paymentInput);
  const replay = await create(paymentInput);
  assert.equal(saved.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.equal(models.state.payments.length, 1);
  assert.equal(models.state.payments[0].date, "2026-12-21");

  const credit = await getManagerMealCreditPaymentDashboard({
    account: manager(),
    ...models,
  });
  assert.deepEqual(credit.summary, {
    totalCredit: 65,
    totalPaid: 10,
    totalOutstanding: 55,
  });
  assert.equal(credit.categories["raw-market"].remaining, 30);
  assert.equal(credit.categories["raw-market"].payments[0].remainingAfterPayment, 30);
  assert.equal(credit.categories["fish-meat"].remaining, 25);

  const mealDashboard = await getManagerMealExpenseDashboard({
    account: manager(),
    ...models,
  });
  assert.equal(mealDashboard.summary.totalMealExpenses, 70);
  assert.equal(mealDashboard.summary.totalCashExpenses, 5);
  assert.equal(mealDashboard.summary.currentMealBalance, 185);
  assert.equal(models.state.expenses[0].creditAmount, 40);

  await assert.rejects(create({ ...paymentInput, amount: 30.01 }, "payment-key-0002"), {
    statusCode: 400,
  });
});

test("credit payments require manager access and cannot refer to unrelated market categories", async () => {
  const models = createModels({
    expenses: [expense(EXPENSE_A, "raw-market", 0, 10)],
    markets: [{
      _id: "000000000000000000000104",
      date: "2026-12-20",
      isDemo: false,
      items: [{ _id: "item-1", category: "fish-meat", cashAmount: 0, creditAmount: 10 }],
    }],
  });
  const payment = {
    category: "raw-market",
    date: "2026-12-21",
    amount: 5,
    marketId: "000000000000000000000104",
  };
  await assert.rejects(
    createManagerMealCreditPayment({
      account: { role: "member" },
      payment,
      idempotencyKey: "payment-key-0001",
      ...models,
    }),
    { statusCode: 403 }
  );
  await assert.rejects(
    createManagerMealCreditPayment({
      account: manager(),
      payment,
      idempotencyKey: "payment-key-0001",
      ...models,
    }),
    { statusCode: 400 }
  );
});

test("expense validation requires positive combined amount, valid date/category, and cent precision", async () => {
  const models = createModels();
  const base = {
    date: "2026-12-21",
    category: "raw-market",
    cashAmount: 10,
    creditAmount: 0,
  };
  const create = (patch) => createManagerMealExpense({
    account: manager(),
    expense: { ...base, ...patch },
    idempotencyKey: "request-key-0001",
    ExpenseModel: models.ExpenseModel,
  });

  await assert.rejects(create({ date: "2026-02-31" }), { statusCode: 400 });
  await assert.rejects(create({ date: "2026-99-99" }), { statusCode: 400 });
  await assert.rejects(create({ category: "rent" }), { statusCode: 400 });
  await assert.rejects(create({ cashAmount: -1 }), { statusCode: 400 });
  await assert.rejects(create({ cashAmount: 1.001 }), { statusCode: 400 });
  await assert.rejects(create({ cashAmount: 0, creditAmount: 0 }), { statusCode: 400 });

  const saved = await create({ cashAmount: 0, creditAmount: 10.25 });
  const replay = await create({ cashAmount: 0, creditAmount: 10.25 });
  assert.equal(saved.duplicate, false);
  assert.equal(replay.duplicate, true);
  await assert.rejects(create({ creditAmount: 12 }), { statusCode: 409 });
});

test("editing and deleting an expense recalculates totals without stored balance mutations", async () => {
  const models = createModels({
    members: [member],
    deposits: [{ user: USER_A, amount: 500, isDemo: false }],
    expenses: [expense(EXPENSE_A, "grocery-market", 100, 25)],
  });
  await updateManagerMealExpense({
    account: manager(),
    expenseId: EXPENSE_A,
    expense: {
      date: "2026-12-20",
      category: "grocery-market",
      cashAmount: 40,
      creditAmount: 60,
    },
    ExpenseModel: models.ExpenseModel,
  });
  const updated = await getManagerMealExpenseDashboard({ account: manager(), ...models });
  assert.equal(updated.summary.totalMealExpenses, 100);
  assert.equal(updated.summary.currentMealBalance, 460);

  await deleteManagerMealExpense({
    account: manager(),
    expenseId: EXPENSE_A,
    ExpenseModel: models.ExpenseModel,
  });
  const deleted = await getManagerMealExpenseDashboard({ account: manager(), ...models });
  assert.equal(deleted.summary.totalMealExpenses, 0);
  assert.equal(deleted.summary.currentMealBalance, 500);
});

test("ordinary members cannot read or write meal expenses", async () => {
  const models = createModels();
  await assert.rejects(
    getManagerMealExpenseDashboard({ account: { role: "member" }, ...models }),
    { statusCode: 403 }
  );
  await assert.rejects(
    createManagerMealExpense({
      account: { role: "member" },
      expense: {
        date: "2026-12-21",
        category: "raw-market",
        cashAmount: 10,
        creditAmount: 0,
      },
      idempotencyKey: "request-key-0001",
      ExpenseModel: models.ExpenseModel,
    }),
    { statusCode: 403 }
  );
  await assert.rejects(
    getManagerMealExpenseDashboard({
      account: { role: "admin", hasManagerResponsibilities: false },
      ...models,
    }),
    { statusCode: 403 }
  );
  const managerAdminDashboard = await getManagerMealExpenseDashboard({
    account: {
      role: "admin",
      hasManagerResponsibilities: true,
      managedBlocks: ["A"],
      isDemo: false,
    },
    ...models,
  });
  assert.equal(managerAdminDashboard.summary.currentMealBalance, 0);
});
