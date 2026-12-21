import {
  createManagerMemberDeposit,
  deleteManagerMemberDeposit,
  getManagerMealBalanceOverview,
  getManagerMemberMealBalance,
  updateManagerMemberDeposit,
} from "../services/managerMealBalanceService.js";

const serializeDeposit = (deposit) => ({
  id: String(deposit._id),
  amount: deposit.amount,
  date: deposit.date,
  createdAt: deposit.createdAt,
});

const handleBalanceError = (res, error, message) => {
  console.error(`${message}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? message : error.message,
  });
};

export const getManagerMealBalance = async (req, res) => {
  try {
    const data = await getManagerMealBalanceOverview({ account: req.account });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleBalanceError(res, error, "Unable to load meal balances");
  }
};

export const getManagerMemberMealBalanceDetail = async (req, res) => {
  try {
    const data = await getManagerMemberMealBalance({
      account: req.account,
      memberId: req.params.memberId,
    });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleBalanceError(res, error, "Unable to load member meal balance");
  }
};

export const addManagerMemberDeposit = async (req, res) => {
  try {
    const result = await createManagerMemberDeposit({
      account: req.account,
      memberId: req.params.memberId,
      amount: req.body?.amount,
      idempotencyKey: req.body?.idempotencyKey,
    });
    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      deposit: serializeDeposit(result.deposit),
      duplicate: result.duplicate,
    });
  } catch (error) {
    return handleBalanceError(res, error, "Unable to add member deposit");
  }
};

export const editManagerMemberDeposit = async (req, res) => {
  try {
    const deposit = await updateManagerMemberDeposit({
      account: req.account,
      memberId: req.params.memberId,
      depositId: req.params.depositId,
      amount: req.body?.amount,
    });
    return res.status(200).json({ success: true, deposit: serializeDeposit(deposit) });
  } catch (error) {
    return handleBalanceError(res, error, "Unable to update member deposit");
  }
};

export const removeManagerMemberDeposit = async (req, res) => {
  try {
    const deposit = await deleteManagerMemberDeposit({
      account: req.account,
      memberId: req.params.memberId,
      depositId: req.params.depositId,
    });
    return res.status(200).json({ success: true, deposit: serializeDeposit(deposit) });
  } catch (error) {
    return handleBalanceError(res, error, "Unable to delete member deposit");
  }
};
