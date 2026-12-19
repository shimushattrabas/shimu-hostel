import { getMemberMealHistoryData, getMemberTodayMealData } from "../services/mealService.js";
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
