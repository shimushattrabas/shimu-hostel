import mongoose from "mongoose";
import Account from "./models/Account.js";

const testAccount = async () => {
  try {
    console.log("Testing Account Model...\n");

    // Valid Member Account
    const memberAccount = new Account({
      loginId: "rahim001",
      passwordHash: "test_hash_only",
      user: new mongoose.Types.ObjectId(),
      role: "member"
    });

    await memberAccount.validate();

    console.log("Member Account Validation: Successful!");

    // Valid Admin Account
    const adminAccount = new Account({
      loginId: "admin001",
      passwordHash: "test_hash_only",
      role: "admin"
    });

    await adminAccount.validate();

    console.log("Admin Account Validation: Successful!");

    // Invalid Member Account
    const invalidAccount = new Account({
      loginId: "test002",
      passwordHash: "test_hash_only",
      role: "member"
    });

    try {
      await invalidAccount.validate();
      console.log("Unexpected: Invalid Account Passed!");

    } catch (error) {
      console.log("Missing User Validation: Working!");
    }

    console.log("\nAll Tests Completed!");

  } catch (error) {
    console.error("Test Failed:", error.message);
  }
};

testAccount();
