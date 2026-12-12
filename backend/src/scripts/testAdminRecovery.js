import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import {
  grantAdminRole,
  recoverAdminAction
} from "../services/adminService.js";

const ADMIN_ONE = "temp-recovery-admin-one";
const ADMIN_TWO = "temp-recovery-admin-two";
const MEMBER_LOGIN = "temp-recovery-member";

const MEMBER_ID = "TEMP-RECOVERY-MEMBER";

const cleanup = async () => {
  const accounts = await Account.find({
    loginId: {
      $in: [ADMIN_ONE, ADMIN_TWO, MEMBER_LOGIN]
    }
  }).select("_id");

  const accountIds = accounts.map(account => account._id);

  await AdminAction.deleteMany({
    $or: [
      { actor: { $in: accountIds } },
      { target: { $in: accountIds } }
    ]
  });

  await Account.deleteMany({
    loginId: {
      $in: [ADMIN_ONE, ADMIN_TWO, MEMBER_LOGIN]
    }
  });

  await User.deleteMany({
    memberId: MEMBER_ID
  });
};

const runTest = async () => {
  try {
    await connectDB();
    await cleanup();

    const user = await User.create({
      memberId: MEMBER_ID,
      name: "Temporary Recovery Member",
      block: "A",
      room: "REC-101",
      monthlyRent: 0,
      joinedAt: new Date(),
      status: "active"
    });

    const adminOne = await Account.create({
      loginId: ADMIN_ONE,
      passwordHash: "temporary-test-hash",
      role: "admin",
      isActive: true
    });

    await Account.create({
      loginId: ADMIN_TWO,
      passwordHash: "temporary-test-hash",
      role: "admin",
      isActive: true
    });

    const member = await Account.create({
      loginId: MEMBER_LOGIN,
      passwordHash: "temporary-test-hash",
      user: user._id,
      role: "member",
      managedBlocks: [],
      isActive: true
    });

    const promotion = await grantAdminRole({
      actorId: adminOne._id,
      targetAccountId: member._id
    });

    const recovery = await recoverAdminAction({
      actorId: adminOne._id,
      actionId: promotion.actionId
    });

    const updatedMember = await Account.findById(member._id);

    const action = await AdminAction.findById(promotion.actionId);

    console.log("\nPromotion Successful:", promotion.success);
    console.log("Recovery Successful:", recovery.success);
    console.log("Restored Role:", updatedMember.role);
    console.log("Action Status:", action.status);

    if (
      promotion.success &&
      recovery.success &&
      updatedMember.role === "member" &&
      action.status === "reverted"
    ) {
      console.log("\nAdmin Promotion Recovery Test Passed!");
    } else {
      throw new Error("Admin Promotion Recovery Test Failed");
    }

  } catch (error) {
    console.error("\nTest Error:", error.message);
    process.exitCode = 1;

  } finally {
    try {
      await cleanup();
      console.log("Temporary Test Data Cleaned");
    } catch (error) {
      console.error("Cleanup Failed:", error.message);
      process.exitCode = 1;
    }

    await mongoose.disconnect();
    console.log("MongoDB Disconnected");
  }
};

runTest();
