import "dotenv/config";

import {
  generateAccessToken,
  verifyAccessToken
} from "./utils/token.js";

const testToken = () => {
  try {
    // Generate a token using a demo account ID
    const demoAccountId = "65a123456789abcdef123456";

    const token = generateAccessToken(demoAccountId);

    console.log("JWT Generated Successfully!");

    // Verify the token
    const decoded = verifyAccessToken(token);

    console.log("JWT Verification: Successful!");
    console.log("Account ID:", decoded.sub);

    // Test an invalid token
    try {
      verifyAccessToken("invalid.demo.token");

      console.log("Unexpected: Invalid token accepted!");

    } catch {
      console.log("Invalid Token: Rejected");
    }

    console.log("\nAll JWT Tests Completed!");

  } catch (error) {
    console.error("JWT Test Failed:", error.message);
  }
};

testToken();
