const adminMiddleware = (req, res, next) => {
  if (!req.account) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  if (req.account.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Admin permission required"
    });
  }

  next();
};

export default adminMiddleware;
