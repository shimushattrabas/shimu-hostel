import assert from "node:assert/strict";
import test from "node:test";

import { getMemberMealMarketInformation } from "./memberMealInformationService.js";
import { getManagerMealBalanceOverview } from "./managerMealBalanceService.js";
import { getManagerMealExpenseDashboard } from "./managerMealExpenseService.js";
import { getManagerMealCreditPaymentDashboard } from "./managerMealCreditPaymentService.js";

const query = (value) => ({
  select() { return this; },
  sort() { return this; },
  lean: async () => value,
});

test("member meal information reuses recorded fund, expense, credit, and market data", async () => {
  const models = {
    UserModel: {
      find(filter) {
        assert.deepEqual(filter, { status: "active", isDemo: false, block: { $in: ["A", "B"] } });
        return query([{
          _id: "member-1",
          memberId: "A-1",
          name: "Member A",
          block: "A",
          room: "1",
          status: "active",
          isDemo: false,
        }]);
      },
    },
    DepositModel: {
      find(filter) {
        assert.deepEqual(filter, { user: { $in: ["member-1"] }, isDemo: false });
        return query([{ user: "member-1", amount: 1000 }]);
      },
    },
    ExpenseModel: {
      find(filter) {
        assert.deepEqual(filter, { isDemo: false });
        return query([{
          _id: "legacy-expense",
          date: "2026-12-21",
          category: "raw-market",
          cashAmount: 100,
          creditAmount: 50,
          createdAt: new Date("2026-12-21T12:00:00.000Z"),
        }]);
      },
    },
    MarketModel: {
      find(filter) {
        assert.deepEqual(filter, { isDemo: false });
        return query([{
          _id: "market-1",
          date: "2026-12-22",
          title: "Weekly market",
          items: [{
            _id: "market-item-1",
            category: "fish-meat",
            cashAmount: 20,
            creditAmount: 30,
          }],
          createdAt: new Date("2026-12-22T12:00:00.000Z"),
        }]);
      },
    },
    PaymentModel: {
      find(filter) {
        assert.deepEqual(filter, { isDemo: false });
        return query([{
          _id: "payment-1",
          category: "raw-market",
          date: "2026-12-23",
          amount: 10,
          market: "market-1",
          createdAt: new Date("2026-12-23T12:00:00.000Z"),
        }]);
      },
    },
  };
  const result = await getMemberMealMarketInformation({
    account: {
      role: "member",
      isDemo: false,
      user: { status: "active" },
    },
    ...models,
  });
  const managerAccount = {
    role: "manager",
    managerAssignmentStatus: "active",
    managerAssignmentBlock: "A",
    managedBlocks: [],
    isDemo: false,
  };
  const [managerExpenses, managerCredit, managerOverview] = await Promise.all([
    getManagerMealExpenseDashboard({ account: managerAccount, ...models }),
    getManagerMealCreditPaymentDashboard({ account: managerAccount, ...models }),
    getManagerMealBalanceOverview({ account: managerAccount, ...models }),
  ]);

  assert.deepEqual(result.summary, {
    totalDeposited: 1000,
    totalMealExpenses: 200,
    remainingExpenses: 70,
    remainingMealFundBalance: 870,
  });
  assert.equal(result.summary.remainingMealFundBalance, managerOverview.summary.remainingBalance);
  assert.equal(result.summary.totalDeposited, managerExpenses.summary.totalDeposited);
  assert.equal(result.summary.totalMealExpenses, managerExpenses.summary.totalMealExpenses);
  assert.equal(result.summary.remainingExpenses, managerCredit.summary.totalOutstanding);
  assert.equal(result.categories["raw-market"].total, 150);
  assert.equal(result.categories["fish-meat"].total, 50);
  assert.deepEqual(result.markets.map((market) => market.date), [
    "2026-12-22",
    "2026-12-21",
  ]);
  assert.equal(result.markets[0].title, "Weekly market");
});

test("meal market information supports managers and admins", async () => {
  for (const account of [
    { role: "manager", isDemo: false, user: { status: "active" } },
    { role: "admin", isDemo: false, user: null },
  ]) {
    const result = await getMemberMealMarketInformation({
      account,
      UserModel: { find: () => query([]) },
      DepositModel: { find: () => query([]) },
      ExpenseModel: { find: () => query([]) },
      MarketModel: { find: () => query([]) },
      PaymentModel: { find: () => query([]) },
    });
    assert.equal(result.success, true);
  }
});

test("meal market information rejects unrelated roles and inactive profiles", async () => {
  await assert.rejects(
    getMemberMealMarketInformation({
      account: { role: "guest", user: { status: "active" } },
    }),
    { statusCode: 403 },
  );
  await assert.rejects(
    getMemberMealMarketInformation({
      account: { role: "member", user: { status: "ex_member" } },
    }),
    { statusCode: 403 },
  );
});
