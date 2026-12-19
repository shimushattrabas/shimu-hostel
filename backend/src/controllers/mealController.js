import {
  getManagerMealRecordsData,
  getMemberMealHistoryData,
  getManagerDailyMealRecordsData,
  getMemberTodayMealData,
  saveManagerDailyMealRecordData,
} from "../services/mealService.js";
import { hasManagerAccess } from "../utils/managerAccess.js";

const loadMealDataForRole = async ({ req, res, role, errorMessage, load }) => {
  try {
    // Only active accounts with the requested role and a linked profile can access meal data.
    const hasRole = role === "manager"
      ? hasManagerAccess(req.account)
      : req.account?.role === role;
    if (!req.account || !hasRole) {
      return res.status(403).json({
        success: false,
        message: `${role[0].toUpperCase()}${role.slice(1)} account required`,
      });
    }

    if (!req.account.user || req.account.user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Active member profile required",
      });
    }

    const data = await load(req.account);
    return res.status(200).json(data);
  } catch (error) {
    console.error(`${errorMessage}:`, error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? errorMessage : error.message,
    });
  }
};

const todayResponse = (account) => async () => ({
  success: true,
  meal: await getMemberTodayMealData({ account }),
});

const historyResponse = (account, monthKey) => async () => ({
  success: true,
  history: await getMemberMealHistoryData({ account, monthKey }),
});

export const getMemberTodayMeal = (req, res) => loadMealDataForRole({
  req,
  res,
  role: "member",
  errorMessage: "Unable to load today's meal information",
  load: todayResponse(req.account),
});

export const getManagerTodayMeal = (req, res) => loadMealDataForRole({
  req,
  res,
  role: "manager",
  errorMessage: "Unable to load today's meal information",
  load: todayResponse(req.account),
});

export const getMemberMealHistory = (req, res) => loadMealDataForRole({
  req,
  res,
  role: "member",
  errorMessage: "Unable to load meal history",
  load: historyResponse(req.account, req.query.month),
});

export const getManagerMealHistory = (req, res) => loadMealDataForRole({
  req,
  res,
  role: "manager",
  errorMessage: "Unable to load meal history",
  load: historyResponse(req.account, req.query.month),
});

export const getManagerMealRecords = async (req, res) => {
  if (!hasManagerAccess(req.account)) {
    return res.status(403).json({
      success: false,
      message: "Manager responsibility required",
    });
  }

  try {
    const records = await getManagerMealRecordsData({
      account: req.account,
      monthKey: req.query.month,
    });
    return res.status(200).json(records);
  } catch (error) {
    console.error("Get Manager Meal Records Error:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to load manager meal records" : error.message,
    });
  }
};

export const getManagerDailyMealRecords = async (req, res) => {
  if (!hasManagerAccess(req.account)) {
    return res.status(403).json({
      success: false,
      message: "Manager responsibility required",
    });
  }

  try {
    const records = await getManagerDailyMealRecordsData({
      account: req.account,
      date: req.query.date,
    });
    return res.status(200).json({ success: true, ...records });
  } catch (error) {
    console.error("Get Manager Daily Meal Records Error:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to load daily manager meal records" : error.message,
    });
  }
};

export const saveManagerDailyMealRecord = async (req, res) => {
  if (!hasManagerAccess(req.account)) {
    return res.status(403).json({
      success: false,
      message: "Manager responsibility required",
    });
  }

  try {
    const record = await saveManagerDailyMealRecordData({
      account: req.account,
      memberId: req.body?.memberId,
      date: req.body?.date,
      slots: req.body?.slots,
      guest: req.body?.guest,
    });
    return res.status(200).json({ success: true, record });
  } catch (error) {
    console.error("Save Manager Daily Meal Record Error:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to save manager meal record" : error.message,
    });
  }
};
