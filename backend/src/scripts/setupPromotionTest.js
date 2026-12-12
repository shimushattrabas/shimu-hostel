import "dotenv/config";

import mongoose from "mongoose";

import User from "../models/User.js";
import Account from "../models/Account.js";
import { hashPassword } from "../utils/password.js";

const runTestSetup = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected");

    const testMemberId = "TEMP-PROMOTION-MEMBER";
    const adminLogin = "temp-promotion-admin";
    const memberLogin = "temp-promotion-member";

    // Remove only leftovers from this specific test
    await Account.deleteMany({
      loginId: {
        $in: [adminLogin, memberLogin]
      }
    });

    await User.deleteMany({
      memberId: testMemberId
    });

    // Create temporary Member profile
    const member = await User.create({
      memberId: testMemberId,
      name: "Temporary Promotion Member",
      block: "A",
      room: "TEST-ROOM",
      monthlyRent: 0,
      joinedAt: new Date(),
      status: "active"
    });

    // Create temporary Admin Account
    await Account.create({
      loginId: adminLogin,
      passwordHash: await hashPassword("TempPromotionAdmin123!"),
      role: "admin",
      mustChangePassword: false
    });

    // Create temporary Member Account
    await Account.create({
      loginId: memberLogin,
      passwordHash: await hashPassword("TempPromotionMember123!"),
      user: member._id,
      role: "member",
      mustChangePassword: false
    });

    console.log("\nPromotion Test Accounts Created!");

    console.log("\nTemporary Admin:");
    console.log("Login ID:", adminLogin);
    console.log("Password: TempPromotionAdmin123!");

    console.log("\nTemporary Member:");
    console.log("Login ID:", memberLogin);
    console.log("Password: TempPromotionMember123!");

    console.log("\nThese accounts are only for testing.");

  } catch (error) {
    console.error("Test Setup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
    console.log("\nMongoDB Disconnected");
  }
};

runTestSetup();
