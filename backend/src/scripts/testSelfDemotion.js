import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import { selfDemoteAdmin } from "../services/adminService.js";

const ADMIN_ONE = "temp-self-demote-one";
const ADMIN_TWO = "temp-self-demote-two";

const MEMBER_ONE = "TEMP-SELF-DEMOTE-ONE";
const MEMBER_TWO = "TEMP-SELF-DEMOTE-TWO";

const cleanup = async () => {
  const accounts = await Account.find({
    loginId: { $in: [ADMIN_ONE, ADMIN_TWO] }
  }).select("_id");

  const accountIds = accounts.map(account => account._id);

  await AdminAction.deleteMany({
    $or: [
      { actor: { $in: accountIds } },
      { target: { $in: accountIds } }
    ]
  });

  await Account.deleteMany({
    loginId: { $in: [ADMIN_ONE, ADMIN_TWO] }
  });

  await User.deleteMany({
    memberId: { $in: [MEMBER_ONE, MEMBER_TWO] }
  });
};

const createTemporaryUser = async (memberId, name, room) => {
  return await User.create({
    memberId,
    name,
    block: "A",
    room,
    monthlyRent: 0,
    joinedAt: new Date(),
    status: "active"
  });
};

const runTest = async () => {
  try {
    await connectDB();

    await cleanup();

    const userOne = await createTemporaryUser(
      MEMBER_ONE,
      "Temporary Admin One",
      "TEST-101"
    );

    const userTwo = await createTemporaryUser(
      MEMBER_TWO,
      "Temporary Admin Two",
      "TEST-102"
    );

    const adminOne = await Account.create({
      loginId: ADMIN_ONE,
      passwordHash: "temporary-test-hash",
      user: userOne._id,
      role: "admin",
      isActive: true
    });

    await Account.create({
      loginId: ADMIN_TWO,
      passwordHash: "temporary-test-hash",
      user: userTwo._id,
      role: "admin",
      isActive: true
    });

    const result = await selfDemoteAdmin(adminOne._id);

    const updatedAdmin = await Account.findById(adminOne._id);

    const action = await AdminAction.findOne({
      actor: adminOne._id,
      target: adminOne._id,
      actionType: "self_demoted"
    });

    console.log("\nSelf-Demotion Result:", result.success);
    console.log("Updated Role:", updatedAdmin.role);
    console.log("Action Type:", action.actionType);
    console.log("Action Status:", action.status);

    const daysRemaining =
      (action.expiresAt.getTime() - Date.now()) /
      (24 * 60 * 60 * 1000);

    console.log(
      "Recovery Deadline Approximately 7 Days:",
      daysRemaining > 6.99 && daysRemaining <= 7
    );

    if (
      result.success &&
      updatedAdmin.role === "member" &&
      action.actionType === "self_demoted" &&
      action.status === "pending" &&
      daysRemaining > 6.99 &&
      daysRemaining <= 7
    ) {
      console.log("\nSelf-Demotion Test Passed!");
    } else {
      throw new Error("Self-Demotion Test Failed");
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
