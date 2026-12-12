import bcrypt from "bcrypt";

const SALT_ROUNDS = 12;

// Generate Password Hash
export const hashPassword = async (password) => {
  return await bcrypt.hash(password, SALT_ROUNDS);
};

// Verify Password
export const comparePassword = async (password, passwordHash) => {
  return await bcrypt.compare(password, passwordHash);
};
