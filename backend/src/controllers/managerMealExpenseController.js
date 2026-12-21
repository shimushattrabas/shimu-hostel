import {
  createManagerMealExpense,
  createManagerMealMarket,
  deleteManagerMealExpense,
  deleteManagerMealMarket,
  getManagerMealExpenseDashboard,
  updateManagerMealMarket,
  updateManagerMealExpense,
} from "../services/managerMealExpenseService.js";
import {
  createManagerMealCreditPayment,
  getManagerMealCreditPaymentDashboard,
} from "../services/managerMealCreditPaymentService.js";

const serializeExpense = (expense) => ({
  id: String(expense._id),
  date: expense.date,
  category: expense.category,
  cashAmount: expense.cashAmount,
  creditAmount: expense.creditAmount,
  totalAmount: Number(expense.cashAmount) + Number(expense.creditAmount),
  createdAt: expense.createdAt,
  updatedAt: expense.updatedAt,
});

const serializeMarket = (market) => ({
  id: String(market._id),
  date: market.date,
  title: market.title || "",
  items: market.items.map((item) => ({
    id: String(item._id),
    category: item.category,
    cashAmount: item.cashAmount,
    creditAmount: item.creditAmount,
  })),
  createdAt: market.createdAt,
  updatedAt: market.updatedAt,
});

const handleExpenseError = (res, error, message) => {
  console.error(`${message}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? message : error.message,
  });
};

export const getManagerMealExpenses = async (req, res) => {
  try {
    const data = await getManagerMealExpenseDashboard({ account: req.account });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to load meal expenses");
  }
};

export const addManagerMealExpense = async (req, res) => {
  try {
    const result = await createManagerMealExpense({
      account: req.account,
      expense: req.body,
      idempotencyKey: req.body?.idempotencyKey,
    });
    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      expense: serializeExpense(result.expense),
      duplicate: result.duplicate,
    });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to save meal expense");
  }
};

export const editManagerMealExpense = async (req, res) => {
  try {
    const expense = await updateManagerMealExpense({
      account: req.account,
      expenseId: req.params.expenseId,
      expense: req.body,
    });
    return res.status(200).json({ success: true, expense: serializeExpense(expense) });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to update meal expense");
  }
};

export const removeManagerMealExpense = async (req, res) => {
  try {
    const expense = await deleteManagerMealExpense({
      account: req.account,
      expenseId: req.params.expenseId,
    });
    return res.status(200).json({ success: true, expense: serializeExpense(expense) });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to delete meal expense");
  }
};

export const addManagerMealMarket = async (req, res) => {
  try {
    const result = await createManagerMealMarket({
      account: req.account,
      market: req.body,
      idempotencyKey: req.body?.idempotencyKey,
    });
    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      market: serializeMarket(result.market),
      duplicate: result.duplicate,
    });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to save market entry");
  }
};

export const editManagerMealMarket = async (req, res) => {
  try {
    const market = await updateManagerMealMarket({
      account: req.account,
      marketId: req.params.marketId,
      market: req.body,
    });
    return res.status(200).json({ success: true, market: serializeMarket(market) });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to update market entry");
  }
};

export const removeManagerMealMarket = async (req, res) => {
  try {
    const market = await deleteManagerMealMarket({
      account: req.account,
      marketId: req.params.marketId,
    });
    return res.status(200).json({ success: true, market: serializeMarket(market) });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to delete market entry");
  }
};

export const getManagerMealCreditPayments = async (req, res) => {
  try {
    const data = await getManagerMealCreditPaymentDashboard({ account: req.account });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to load credit payments");
  }
};

export const addManagerMealCreditPayment = async (req, res) => {
  try {
    const result = await createManagerMealCreditPayment({
      account: req.account,
      payment: req.body,
      idempotencyKey: req.body?.idempotencyKey,
    });
    const payment = result.payment;
    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      duplicate: result.duplicate,
      payment: {
        id: String(payment._id),
        category: payment.category,
        date: payment.date,
        amount: payment.amount,
        marketId: payment.market ? String(payment.market) : null,
        createdAt: payment.createdAt,
      },
    });
  } catch (error) {
    return handleExpenseError(res, error, "Unable to save credit payment");
  }
};
