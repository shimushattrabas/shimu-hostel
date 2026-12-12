import "dotenv/config";

import mongoose from "mongoose";

import User from "../models/User.js";
import Account from "../models/Account.js";
import AdminAction from "../models/AdminAction.js";

import { grantAdminRole } from "../services/adminService.js";

const TEST_ADMIN_LOGIN = "temp-service-admin";
const TEST_MEMBER_LOGIN = "temp-service-member";
const TEST_MEMBER_ID = "TEMP-SERVICE-MEMBER";

const cleanup = async () => {
  const testAccounts = await Account.find({
    loginId: {
      $in: [TEST_ADMIN_LOGIN, TEST_MEMBER_LOGIN]
    }
  }).select("_id");

  const accountIds = testAccounts.map(account => account._id);

  await AdminAction.deleteMany({
    $or: [
      { actor: { $in: accountIds } },
      { target: { $in: accountIds } }
    ]
  });

  await Account.deleteMany({
    loginId: {
      $in: [TEST_ADMIN_LOGIN, TEST_MEMBER_LOGIN]
    }
  });

  await User.deleteMany({
    memberId: TEST_MEMBER_ID
  });
};

const runTest = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected");

    // Remove leftovers from an interrupted test
    await cleanup();

    // Create temporary Admin
    const admin = await Account.create({
      loginId: TEST_ADMIN_LOGIN,
      passwordHash: "temporary-test-hash",
      role: "admin",
      mustChangePassword: false
    });

    // Create temporary Member
    const member = await User.create({
      memberId: TEST_MEMBER_ID,
      name: "Temporary Service Member",
      block: "A",
      room: "TEST-ROOM",
      monthlyRent: 0,
      joinedAt: new Date(),
      status: "active"
    });

    const memberAccount = await Account.create({
      loginId: TEST_MEMBER_LOGIN,
      passwordHash: "temporary-test-hash",
      user: member._id,
      role: "member",
      mustChangePassword: false
    });

    // Test Admin Promotion
    const result = await grantAdminRole({
      actorId: admin._id,
      targetAccountId: memberAccount._id
    });

    console.log("\nPromotion Result:", result.success);

    // Verify updated Account
    const updatedAccount = await Account.findById(memberAccount._id);

    console.log("Updated Role:", updatedAccount.role);

    // Verify AdminAction record
    const action = await AdminAction.findById(result.actionId);

    console.log("Action Type:", action.actionType);
    console.log("Action Status:", action.status);

    const expectedDeadline =
      Date.now() + 7 * 24 * 60 * 60 * 1000;

    const deadlineDifference = Math.abs(
      action.expiresAt.getTime() - expectedDeadline
    );

    if (
      updatedAccount.role !== "admin" ||
      !action ||
      action.status !== "pending" ||
      action.actionType !== "admin_granted" ||
      deadlineDifference > 5000
    ) {
      throw new Error("Admin Promotion Test Failed");
    }

    console.log("\nAdmin Promotion Test Passed!");

  } catch (error) {
    console.error("\nTest Failed:", error.message);
    process.exitCode = 1;

  } finally {
    try {
      if (mongoose.connection.readyState === 1) {
        await cleanup();
        console.log("Temporary Test Data Cleaned");
      }
    } catch (cleanupError) {
      console.error("Cleanup Failed:", cleanupError.message);
      process.exitCode = 1;
    }

    await mongoose.disconnect();
    console.log("MongoDB Disconnected");
  }
};

runTest();
