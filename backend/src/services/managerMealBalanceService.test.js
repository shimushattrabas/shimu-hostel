import assert from "node:assert/strict";
import test from "node:test";

import {
  createManagerMemberDeposit,
  deleteManagerMemberDeposit,
  getManagerMealBalanceOverview,
  getManagerMemberMealBalance,
  updateManagerMemberDeposit,
  validateDepositAmount,
} from "./managerMealBalanceService.js";

const USER_A = "00000000000000000000000a";
const USER_B = "00000000000000000000000b";
const DEPOSIT_A = "000000000000000000000101";
const DEPOSIT_B = "000000000000000000000102";
const DEPOSIT_C = "000000000000000000000103";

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
          const a = field === "_id" ? String(left[field]) : left[field];
          const b = field === "_id" ? String(right[field]) : right[field];
          if (a === b) continue;
          return (a < b ? -1 : 1) * direction;
        }
        return 0;
      });
    },
  };
  return query;
};

const matchesMember = (member, filter) => (
  member &&
  (!filter._id || String(member._id) === String(filter._id)) &&
  (!filter.status || member.status === filter.status) &&
  member.isDemo === filter.isDemo &&
  (!filter.block || filter.block.$in.includes(member.block))
);

const matchesDeposit = (deposit, filter) => (
  deposit &&
  (!filter._id || String(deposit._id) === String(filter._id)) &&
  (!filter.user || (
    filter.user.$in
      ? filter.user.$in.some((id) => String(id) === String(deposit.user))
      : String(filter.user) === String(deposit.user)
  )) &&
  (filter.isDemo === undefined || deposit.isDemo === filter.isDemo) &&
  (!filter.idempotencyKey || deposit.idempotencyKey === filter.idempotencyKey)
);

const createMemoryModels = ({ members = [], deposits = [], expenses = [], payments = [] } = {}) => {
  const state = {
    members: structuredClone(members),
    deposits: structuredClone(deposits),
    expenses: structuredClone(expenses),
    markets: [],
    payments: structuredClone(payments),
    nextId: 500,
  };
  const UserModel = {
    find(filter) {
      return makeQuery(() => state.members.filter((member) => matchesMember(member, filter)));
    },
    findOne(filter) {
      return makeQuery(() => state.members.find((member) => matchesMember(member, filter)) || null);
    },
    async updateOne(filter) {
      const member = state.members.find((item) => matchesMember(item, filter));
      return { matchedCount: member ? 1 : 0 };
    },
  };
  const DepositModel = {
    find(filter) {
      return makeQuery(() => state.deposits.filter((deposit) => matchesDeposit(deposit, filter)));
    },
    findOne(filter) {
      return makeQuery(() => state.deposits.find((deposit) => matchesDeposit(deposit, filter)) || null);
    },
    async create(docs) {
      const created = docs.map((doc) => {
        state.nextId += 1;
        const record = {
          _id: state.nextId.toString(16).padStart(24, "0"),
          createdAt: new Date("2026-12-21T10:00:00.000Z"),
          ...doc,
        };
        state.deposits.push(record);
        return record;
      });
      return created;
    },
    findOneAndUpdate(filter, update) {
      const deposit = state.deposits.find((item) => matchesDeposit(item, filter));
      if (deposit) Object.assign(deposit, update.$set);
      return makeQuery(() => deposit || null);
    },
    findOneAndDelete(filter) {
      const index = state.deposits.findIndex((item) => matchesDeposit(item, filter));
      const [deposit] = index < 0 ? [] : state.deposits.splice(index, 1);
      return makeQuery(() => deposit || null);
    },
  };
  const ExpenseModel = {
    find(filter) {
      return makeQuery(() => state.expenses.filter((expense) => expense.isDemo === filter.isDemo));
    },
  };
  const MarketModel = {
    find(filter) {
      return makeQuery(() => state.markets.filter((market) => market.isDemo === filter.isDemo));
    },
  };
  const PaymentModel = {
    find(filter) {
      return makeQuery(() => state.payments.filter((payment) => payment.isDemo === filter.isDemo));
    },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  return { state, UserModel, DepositModel, ExpenseModel, MarketModel, PaymentModel, startSession };
};

const member = (id, block, overrides = {}) => ({
  _id: id,
  memberId: `SH-${block}-01`,
  name: `Member ${block}`,
  block,
  room: "01",
  profileImage: "",
  coverImage: "",
  status: "active",
  isDemo: false,
  ...overrides,
});

const manager = (blocks = ["A"]) => ({
  _id: "000000000000000000000001",
  role: "manager",
  managerAssignmentStatus: "active",
  managedBlocks: blocks,
  user: { block: "A" },
  isDemo: false,
});

const deposit = (id, user, amount, date, overrides = {}) => ({
  _id: id,
  user,
  amount,
  date,
  isDemo: false,
  createdAt: new Date(`${date}T10:00:00.000Z`),
  ...overrides,
});

const withTransactionDependencies = (models) => ({
  UserModel: models.UserModel,
  DepositModel: models.DepositModel,
  startSession: models.startSession,
});

test("validates positive deposit amounts and BDT precision without an arbitrary cap", () => {
  assert.equal(validateDepositAmount(0.01).amount, 0.01);
  assert.equal(validateDepositAmount(5000).amount, 5000);
  assert.equal(validateDepositAmount(5001).amount, 5001);
  assert.equal(validateDepositAmount(12.5).amount, 12.5);
  for (const amount of ["", 0, -1, "not money", 1.001]) {
    assert.throws(() => validateDepositAmount(amount), { statusCode: 400 });
  }
});

test("overview includes both blocks and prioritizes the manager's assigned block", async () => {
  const models = createMemoryModels({
    members: [
      member(USER_A, "A"),
      member(USER_B, "B"),
      member("00000000000000000000000c", "A", { status: "ex_member" }),
      member("00000000000000000000000d", "A", { isDemo: true }),
    ],
    deposits: [
      deposit(DEPOSIT_A, USER_A, 125.5, "2026-12-03"),
      deposit(DEPOSIT_B, USER_B, 900, "2026-12-04"),
    ],
    expenses: [
      { category: "raw-market", cashAmount: 50, creditAmount: 30, isDemo: false },
    ],
    payments: [
      { amount: 25, isDemo: false },
    ],
  });
  const result = await getManagerMealBalanceOverview({
    account: manager(["A"]),
    now: new Date("2026-12-21T10:00:00.000Z"),
    UserModel: models.UserModel,
    DepositModel: models.DepositModel,
    ExpenseModel: models.ExpenseModel,
    MarketModel: models.MarketModel,
    PaymentModel: models.PaymentModel,
  });

  assert.equal(result.summary.totalDeposited, 1025.5);
  assert.equal(result.summary.mealExpenses, 80);
  assert.equal(result.summary.cashExpenses, 50);
  assert.equal(result.summary.creditExpenses, 30);
  assert.equal(result.summary.creditPaymentsPaid, 25);
  assert.equal(result.summary.remainingBalance, 950.5);
  assert.equal(result.meta.expenseTrackingAvailable, true);
  assert.deepEqual(result.blocks.map((block) => block.block), ["A", "B"]);
  assert.deepEqual(result.blocks[0].members.map((entry) => entry.id), [USER_A]);
  assert.equal(result.blocks[0].members[0].currentBalance, null);

  const adminWithBlockAssignment = await getManagerMealBalanceOverview({
    account: {
      role: "admin",
      hasManagerResponsibilities: true,
      managedBlocks: ["A"],
      managerAssignmentBlock: "B",
      isDemo: false,
    },
    now: new Date("2026-12-21T10:00:00.000Z"),
    UserModel: models.UserModel,
    DepositModel: models.DepositModel,
    ExpenseModel: models.ExpenseModel,
    MarketModel: models.MarketModel,
    PaymentModel: models.PaymentModel,
  });
  assert.deepEqual(adminWithBlockAssignment.blocks.map((block) => block.block), ["B", "A"]);

  const blockBResult = await getManagerMealBalanceOverview({
    account: manager(["B"]),
    now: new Date("2026-12-21T10:00:00.000Z"),
    UserModel: models.UserModel,
    DepositModel: models.DepositModel,
    ExpenseModel: models.ExpenseModel,
    MarketModel: models.MarketModel,
    PaymentModel: models.PaymentModel,
  });
  assert.deepEqual(blockBResult.blocks.map((block) => block.block), ["B", "A"]);
});

test("member details use Dhaka current month deposits and return latest deposit first", async () => {
  const models = createMemoryModels({
    members: [member(USER_A, "A")],
    deposits: [
      deposit(DEPOSIT_A, USER_A, 25, "2026-12-05"),
      deposit(DEPOSIT_B, USER_A, 75.5, "2026-12-21"),
      deposit(DEPOSIT_C, USER_A, 50, "2026-12-22"),
    ],
  });
  const result = await getManagerMemberMealBalance({
    account: manager(["B"]),
    memberId: USER_A,
    now: new Date("2026-12-21T10:00:00.000Z"),
    UserModel: models.UserModel,
    DepositModel: models.DepositModel,
    ExpenseModel: models.ExpenseModel,
    MarketModel: models.MarketModel,
    PaymentModel: models.PaymentModel,
  });

  assert.equal(result.meta.currentMonth, "2026-12");
  assert.equal(result.member.monthlyDeposits, 100.5);
  assert.equal(result.member.totalDeposited, 150.5);
  assert.equal(result.member.currentBalance, null);
  assert.equal(result.deposits[0].id, DEPOSIT_C);
});

test("adds and replays deposits above 5,000 BDT without changing idempotency behavior", async () => {
  const models = createMemoryModels({
    members: [member(USER_A, "A")],
    deposits: [
      deposit(DEPOSIT_A, USER_A, 4000, "2026-11-01"),
      deposit(DEPOSIT_B, USER_A, 900, "2026-12-01"),
    ],
  });
  const dependencies = withTransactionDependencies(models);
  const args = {
    ...dependencies,
    account: manager(["B"]),
    memberId: USER_A,
    amount: 5001,
    idempotencyKey: "request-key-0001",
    now: new Date("2026-12-21T10:00:00.000Z"),
  };

  const first = await createManagerMemberDeposit(args);
  const replay = await createManagerMemberDeposit(args);
  assert.equal(first.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.equal(models.state.deposits.length, 3);

  await assert.rejects(
    createManagerMemberDeposit({ ...args, amount: 5002 }),
    { statusCode: 409 }
  );
  const additional = await createManagerMemberDeposit({
    ...args,
    amount: 0.25,
    idempotencyKey: "request-key-0002",
  });
  assert.equal(additional.deposit.amount, 0.25);
  assert.equal(models.state.deposits.length, 4);
});

test("edits above 5,000 BDT preserve deposit identity and deletes cannot be repeated", async () => {
  const originalDate = "2026-12-02";
  const originalCreatedAt = new Date("2026-12-02T10:00:00.000Z");
  const models = createMemoryModels({
    members: [member(USER_A, "A")],
    deposits: [
      deposit(DEPOSIT_A, USER_A, 3000, originalDate, { createdAt: originalCreatedAt }),
      deposit(DEPOSIT_B, USER_A, 2000, "2026-12-03"),
    ],
  });
  const dependencies = withTransactionDependencies(models);

  const updated = await updateManagerMemberDeposit({
    ...dependencies,
    account: manager(["B"]),
    memberId: USER_A,
    depositId: DEPOSIT_A,
    amount: 6000,
  });
  assert.equal(updated._id, DEPOSIT_A);
  assert.equal(updated.amount, 6000);
  assert.equal(updated.date, originalDate);
  assert.equal(updated.createdAt.toISOString(), originalCreatedAt.toISOString());

  const removed = await deleteManagerMemberDeposit({
    ...dependencies,
    account: manager(),
    memberId: USER_A,
    depositId: DEPOSIT_A,
  });
  assert.equal(removed._id, DEPOSIT_A);
  assert.equal(models.state.deposits.length, 1);
  await assert.rejects(
    deleteManagerMemberDeposit({
      ...dependencies,
      account: manager(),
      memberId: USER_A,
      depositId: DEPOSIT_A,
    }),
    { statusCode: 404 }
  );
});

test("denies ordinary members but allows managers to view member details in either block", async () => {
  const models = createMemoryModels({
    members: [member(USER_A, "A"), member(USER_B, "B")],
  });
  await assert.rejects(
    getManagerMealBalanceOverview({
      account: { role: "member", user: { block: "A" }, isDemo: false },
      UserModel: models.UserModel,
      DepositModel: models.DepositModel,
      ExpenseModel: models.ExpenseModel,
      MarketModel: models.MarketModel,
      PaymentModel: models.PaymentModel,
    }),
    { statusCode: 403 }
  );
  const otherBlockDetails = await getManagerMemberMealBalance({
    account: manager(["A"]),
    memberId: USER_B,
    UserModel: models.UserModel,
    DepositModel: models.DepositModel,
    ExpenseModel: models.ExpenseModel,
    MarketModel: models.MarketModel,
    PaymentModel: models.PaymentModel,
  });
  assert.equal(otherBlockDetails.member.id, USER_B);
});

test("admin accounts require manager responsibilities and retain existing all-block access", async () => {
  const models = createMemoryModels({
    members: [member(USER_A, "A"), member(USER_B, "B")],
  });
  const result = await getManagerMealBalanceOverview({
    account: {
      role: "admin",
      hasManagerResponsibilities: true,
      managedBlocks: ["A"],
      isDemo: false,
    },
    UserModel: models.UserModel,
    DepositModel: models.DepositModel,
    ExpenseModel: models.ExpenseModel,
    MarketModel: models.MarketModel,
    PaymentModel: models.PaymentModel,
  });
  assert.deepEqual(result.blocks.map((block) => block.block), ["A", "B"]);

  await assert.rejects(
    getManagerMealBalanceOverview({
      account: { role: "admin", hasManagerResponsibilities: false, isDemo: false },
      UserModel: models.UserModel,
      DepositModel: models.DepositModel,
    }),
    { statusCode: 403 }
  );
});
