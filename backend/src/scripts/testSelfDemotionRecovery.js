import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import {
  selfDemoteAdmin,
  recoverAdminAction
} from "../services/adminService.js";

const ADMIN_ONE = "temp-self-recovery-one";
const ADMIN_TWO = "temp-self-recovery-two";

const MEMBER_ONE = "TEMP-SELF-RECOVERY-ONE";
const MEMBER_TWO = "TEMP-SELF-RECOVERY-TWO";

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

const createUser = async (memberId, name, room) => {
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

    const userOne = await createUser(
      MEMBER_ONE,
      "Temporary Recovery Admin One",
      "REC-201"
    );

    const userTwo = await createUser(
      MEMBER_TWO,
      "Temporary Recovery Admin Two",
      "REC-202"
    );

    const adminOne = await Account.create({
      loginId: ADMIN_ONE,
      passwordHash: "temporary-test-hash",
      user: userOne._id,
      role: "admin",
      managedBlocks: ["A"],
      isActive: true
    });

    await Account.create({
      loginId: ADMIN_TWO,
      passwordHash: "temporary-test-hash",
      user: userTwo._id,
      role: "admin",
      isActive: true
    });

    const demotion = await selfDemoteAdmin(adminOne._id);

    const recovery = await recoverAdminAction({
      actorId: adminOne._id,
      actionId: demotion.actionId
    });

    const updatedAdmin = await Account.findById(adminOne._id);

    const action = await AdminAction.findById(demotion.actionId);

    console.log("\nDemotion Successful:", demotion.success);
    console.log("Recovery Successful:", recovery.success);
    console.log("Restored Role:", updatedAdmin.role);
    console.log(
      "Restored Block Permissions:",
      updatedAdmin.managedBlocks
    );
    console.log("Action Status:", action.status);

    if (
      demotion.success &&
      recovery.success &&
      updatedAdmin.role === "admin" &&
      updatedAdmin.managedBlocks.includes("A") &&
      action.status === "reverted"
    ) {
      console.log("\nSelf-Demotion Recovery Test Passed!");
    } else {
      throw new Error("Self-Demotion Recovery Test Failed");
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
