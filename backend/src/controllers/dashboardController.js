import { getMemberDashboardData } from "../services/dashboardService.js";
import {
  getActiveMemberDetails,
  getActiveMemberDirectory,
} from "../services/memberDirectoryService.js";
import { hasManagerAccess } from "../utils/managerAccess.js";

const sendRoleDashboard = async ({ req, res, role, errorMessage }) => {
  try {
    // Only active accounts with the requested role and a linked profile can access dashboard data.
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

    const data = await getMemberDashboardData({ account: req.account });

    return res.status(200).json({
      success: true,
      dashboard: data,
    });
  } catch (error) {
    console.error(`${errorMessage}:`, error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? errorMessage : error.message,
    });
  }
};

export const getMemberDashboard = (req, res) => sendRoleDashboard({
  req,
  res,
  role: "member",
  errorMessage: "Unable to load member dashboard",
});

// Manager dashboard reuses the same read-only dashboard data for the manager's
// own linked member profile. No manager-specific records or business logic.
export const getManagerDashboard = (req, res) => sendRoleDashboard({
  req,
  res,
  role: "manager",
  errorMessage: "Unable to load manager dashboard",
});

export const getAdminDashboard = (req, res) => sendRoleDashboard({
  req,
  res,
  role: "admin",
  errorMessage: "Unable to load admin personal dashboard",
});

export const getMemberDirectory = async (req, res) => {
  try {
    const directory = await getActiveMemberDirectory({ account: req.account });
    return res.status(200).json(directory);
  } catch (error) {
    console.error("Unable to load active member directory:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to load active member directory" : error.message,
    });
  }
};

export const getMemberDirectoryProfile = async (req, res) => {
  try {
    const result = await getActiveMemberDetails({
      account: req.account,
      memberId: req.params.memberId,
    });
    return res.status(200).json(result);
  } catch (error) {
    console.error("Unable to load active member profile:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to load active member profile" : error.message,
    });
  }
};
