import mongoose from "mongoose";
import "dotenv/config";

import User from "./models/User.js";
import Account from "./models/Account.js";

const testRelationship = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected!\n");

    // Create a temporary User document
    const user = await User.create({
      memberId: "SH-REL-001",
      name: "Relationship Test",
      block: "A",
      room: "101",
      monthlyRent: 2500,
      joinedAt: new Date("2026-01-01")
    });

    // Create a linked Account
    const account = await Account.create({
      loginId: "relationship001",
      passwordHash: "test_hash_only",
      user: user._id,
      role: "member"
    });

    console.log("User and Account Created!");

    // Retrieve Account with User information
    const result = await Account.findById(account._id)
      .populate("user");

    console.log("\nRelationship Test Successful!");

    console.log({
      loginId: result.loginId,
      role: result.role,
      memberName: result.user.name,
      memberId: result.user.memberId
    });

    // Clean up test documents
    await Account.deleteOne({ _id: account._id });
    await User.deleteOne({ _id: user._id });

    console.log("\nTest Documents Deleted!");

  } catch (error) {
    console.error("Test Failed:", error.message);

  } finally {
    await mongoose.disconnect();
  }
};

testRelationship();
