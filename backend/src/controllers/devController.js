import Account from "../models/Account.js";
import { getMemberDashboardData } from "../services/dashboardService.js";
import { getMemberMealHistoryData, getMemberTodayMealData } from "../services/mealService.js";

const isProduction = () => process.env.NODE_ENV === "production";

const findDemoMemberAccount = async () => {
  const demoAccount = await Account.findOne({
    loginId: "demo_member",
    isDemo: true,
    role: "member",
    isActive: true,
  }).populate("user");

  if (
    !demoAccount ||
    !demoAccount.user ||
    demoAccount.user.isDemo !== true ||
    demoAccount.user.memberId !== "DEMO-MEMBER-001" ||
    demoAccount.user.status !== "active"
  ) {
    return null;
  }
  return demoAccount;
};

export const getDemoMemberDashboardPreview = async (req, res) => {
  try {
    if (isProduction()) {
      return res.status(404).json({ success: false, message: "Not found" });
    }

    const demoAccount = await findDemoMemberAccount();

    if (!demoAccount) {
      return res.status(404).json({
        success: false,
        message: "Demo member not found. Run the demo seed script first.",
      });
    }

    const dashboard = await getMemberDashboardData({ account: demoAccount });
    return res.status(200).json({
      success: true,
      preview: true,
      dashboard,
    });
  } catch (error) {
    console.error("Demo preview error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load demo preview" });
  }
};

export const getDemoMemberTodayMealPreview = async (req, res) => {
  try {
    if (isProduction()) {
      return res.status(404).json({ success: false, message: "Not found" });
    }

    const demoAccount = await findDemoMemberAccount();
    if (!demoAccount) {
      return res.status(404).json({
        success: false,
        message: "Demo member not found. Run the demo seed script first.",
      });
    }

    const meal = await getMemberTodayMealData({ account: demoAccount });
    return res.status(200).json({
      success: true,
      preview: true,
      meal,
    });
  } catch (error) {
    console.error("Demo today meal preview error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load demo meal preview" });
  }
};

export const getDemoMemberMealHistoryPreview = async (req, res) => {
  try {
    if (isProduction()) {
      return res.status(404).json({ success: false, message: "Not found" });
    }

    const demoAccount = await findDemoMemberAccount();
    if (!demoAccount) {
      return res.status(404).json({
        success: false,
        message: "Demo member not found. Run the demo seed script first.",
      });
    }

    const history = await getMemberMealHistoryData({
      account: demoAccount,
      monthKey: req.query.month,
    });
    return res.status(200).json({
      success: true,
      preview: true,
      history,
    });
  } catch (error) {
    console.error("Demo meal history preview error:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to load demo meal history preview" : error.message,
    });
  }
};
