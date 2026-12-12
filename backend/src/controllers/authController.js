import Account from "../models/Account.js";
import User from "../models/User.js";

import { comparePassword } from "../utils/password.js";
import { generateAccessToken } from "../utils/token.js";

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
      .populate("user", "memberId name status");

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

    // Generate JWT
    const token = generateAccessToken(account._id);

    // Send safe account information
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      account: {
        loginId: account.loginId,
        role: account.role,
        managedBlocks: account.managedBlocks,
        mustChangePassword: account.mustChangePassword,
        user: account.user
          ? {
              memberId: account.user.memberId,
              name: account.user.name,
              status: account.user.status
            }
          : null
      }
    });

  } catch (error) {
    console.error("Login Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};
