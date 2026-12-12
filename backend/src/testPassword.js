import {
  hashPassword,
  comparePassword
} from "./utils/password.js";

const testPassword = async () => {
  try {
    const originalPassword = "DemoPassword123";

    // Generate Hash
    const passwordHash = await hashPassword(originalPassword);

    console.log("Password Hash Generated!");

    // Verify Correct Password
    const correctPassword = await comparePassword(
      originalPassword,
      passwordHash
    );

    console.log(
      "Correct Password:",
      correctPassword ? "Accepted" : "Rejected"
    );

    // Verify Incorrect Password
    const wrongPassword = await comparePassword(
      "WrongPassword123",
      passwordHash
    );

    console.log(
      "Wrong Password:",
      wrongPassword ? "Accepted" : "Rejected"
    );

  } catch (error) {
    console.error("Password Test Failed:", error.message);
  }
};

testPassword();
