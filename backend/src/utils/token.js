import jwt from "jsonwebtoken";

const getSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from environment variables");
  }

  return process.env.JWT_SECRET;
};

// Generate JWT Access Token
export const generateAccessToken = (accountId) => {
  return jwt.sign(
    {},
    getSecret(),
    {
      subject: String(accountId),
      expiresIn: "1d"
    }
  );
};

// Verify JWT Access Token
export const verifyAccessToken = (token) => {
  return jwt.verify(token, getSecret());
};
