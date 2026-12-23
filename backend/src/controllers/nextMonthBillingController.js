import {
  getNextMonthBilling,
  saveNextMonthBilling,
} from "../services/nextMonthBillingService.js";

const respondWithError = (res, error, fallbackMessage) => {
  console.error(`${fallbackMessage}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? fallbackMessage : error.message,
  });
};

export const getNextMonthBillingController = async (req, res) => {
  try {
    const data = await getNextMonthBilling({
      account: req.account,
      billingMonth: req.query.month,
    });
    return res.status(200).json(data);
  } catch (error) {
    return respondWithError(res, error, "Unable to load next month billing");
  }
};

export const saveNextMonthBillingController = async (req, res) => {
  try {
    const result = await saveNextMonthBilling({
      account: req.account,
      billingMonth: req.body?.billingMonth,
      records: req.body?.records,
      gasDistribution: req.body?.gasDistribution,
    });
    return res.status(200).json(result);
  } catch (error) {
    return respondWithError(res, error, "Unable to save next month billing");
  }
};
