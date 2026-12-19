import Account from "../models/Account.js";
import { verifyAccessToken } from "../utils/token.js";
import { resolveManagerAssignmentContext } from "../services/managerAssignmentService.js";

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

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token"
      });
    }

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

    await resolveManagerAssignmentContext(account);
    req.account = account;

    next();

  } catch (error) {
    console.error("Authentication Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to verify authenticated account"
    });
  }
};

export default authMiddleware;
