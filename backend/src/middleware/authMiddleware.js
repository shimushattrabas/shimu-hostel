import Account from "../models/Account.js";
import { verifyAccessToken } from "../utils/token.js";

const isProduction = () => process.env.NODE_ENV === "production";

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token required"
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = verifyAccessToken(token);

    const account = await Account.findById(decoded.sub)
      .select("-passwordHash")
      .populate("user");

    if (!account || !account.isActive) {
      return res.status(401).json({
        success: false,
        message: "Invalid or inactive account"
      });
    }

    // Defense in depth: demo accounts are not allowed in production
    if (isProduction() && account.isDemo) {
      return res.status(403).json({
        success: false,
        message: "Demo access is not available in production"
      });
    }

    req.account = account;

    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });
  }
};

export default authMiddleware;
