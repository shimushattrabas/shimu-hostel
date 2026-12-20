import Account from "../models/Account.js";

import { comparePassword } from "../utils/password.js";
import { generateAccessToken } from "../utils/token.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";
import { resolveManagerAssignmentContext } from "../services/managerAssignmentService.js";

const isProduction = () => process.env.NODE_ENV === "production";

const toSafeAccount = (account) => {
  const user = account.user;
  const imageVersion = user?.updatedAt ? String(new Date(user.updatedAt).getTime()) : "";
  return {
    loginId: account.loginId,
    role: account.role,
    themePreference: account.themePreference || "system",
    managedBlocks: account.managedBlocks,
    hasManagerResponsibilities: Boolean(account.hasManagerResponsibilities || account.managedBlocks?.length),
    managerAssignmentStatus: account.managerAssignmentStatus || null,
    mustChangePassword: account.mustChangePassword,
    isDemo: Boolean(account.isDemo),
    user: user
      ? {
          memberId: user.memberId,
          name: user.name,
          status: user.status,
          block: user.block,
          room: user.room,
          joinedAt: user.joinedAt,
          // Resolve stored repo-relative paths for dashboard/header consumers.
          profileImage: resolveStoredImagePath(user.profileImage || "", imageVersion),
          coverImage: resolveStoredImagePath(user.coverImage || "", imageVersion),
          profileImagePath: user.profileImage || "",
          coverImagePath: user.coverImage || "",
        }
      : null,
  };
};

export const login = async (req, res) => {
  try {
    const { loginId, password } = req.body;

    // Validate input
    if (
      typeof loginId !== "string" ||
      !loginId.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Login ID and password are required"
      });
    }

    // Find account
    const account = await Account.findOne({
      loginId: loginId.trim().toLowerCase()
    })
      .select("+passwordHash")
      .populate("user", "memberId name status block room joinedAt profileImage coverImage isDemo updatedAt");

    // Check credentials
    if (!account) {
      return res.status(401).json({
        success: false,
        message: "Invalid login ID or password"
      });
    }

    const passwordIsCorrect = await comparePassword(
      password,
      account.passwordHash
    );

    if (!passwordIsCorrect) {
      return res.status(401).json({
        success: false,
        message: "Invalid login ID or password"
      });
    }

    // Check account status
    if (!account.isActive) {
      return res.status(403).json({
        success: false,
        message: "This account is inactive"
      });
    }

    // Demo login must not work in production
    if (isProduction() && account.isDemo) {
      return res.status(403).json({
        success: false,
        message: "Demo access is not available in production"
      });
    }

    await resolveManagerAssignmentContext(account);

    // Generate JWT
    const token = generateAccessToken(account._id);

    // Send safe account information
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      account: toSafeAccount(account)
    });

  } catch (error) {
    console.error("Login Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

export const getCurrentSession = async (req, res) => {
  try {
    // authMiddleware has already attached a safe account with populated user
    const account = req.account;
    if (!account) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Defense in depth: block demo sessions in production
    if (isProduction() && account.isDemo) {
      return res.status(403).json({
        success: false,
        message: "Demo access is not available in production"
      });
    }

    return res.status(200).json({
      success: true,
      account: toSafeAccount(account),
    });
  } catch (error) {
    console.error("Session Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to load session",
    });
  }
};
