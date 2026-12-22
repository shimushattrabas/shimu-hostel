import { getMealCreditPaymentSummary } from "./managerMealCreditPaymentService.js";
import { getMealExpenseDashboardData } from "./managerMealExpenseService.js";
import { ensureSharedInformationAccess } from "../utils/sharedInformationAccess.js";

export const getMemberMealMarketInformation = async ({
  account,
  UserModel,
  DepositModel,
  ExpenseModel,
  MarketModel,
  PaymentModel,
}) => {
  ensureSharedInformationAccess(account);

  const isDemo = Boolean(account.isDemo);
  const modelOptions = {
    ...(UserModel ? { UserModel } : {}),
    ...(DepositModel ? { DepositModel } : {}),
    ...(ExpenseModel ? { ExpenseModel } : {}),
    ...(MarketModel ? { MarketModel } : {}),
    ...(PaymentModel ? { PaymentModel } : {}),
  };
  const [expenseData, creditSummary] = await Promise.all([
    getMealExpenseDashboardData({ isDemo, ...modelOptions }),
    getMealCreditPaymentSummary({
      isDemo,
      ...(ExpenseModel ? { ExpenseModel } : {}),
      ...(MarketModel ? { MarketModel } : {}),
      ...(PaymentModel ? { PaymentModel } : {}),
    }),
  ]);

  return {
    success: true,
    summary: {
      totalDeposited: expenseData.summary.totalDeposited,
      totalMealExpenses: expenseData.summary.totalMealExpenses,
      remainingExpenses: creditSummary.totalOutstanding,
      remainingMealFundBalance: expenseData.summary.currentMealBalance,
    },
    categories: expenseData.categories,
    markets: expenseData.markets,
  };
};
