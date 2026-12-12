import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import { grantAdminRole } from "../services/adminService.js";

const suffix = Date.now().toString();

let actor;
let target;
let user;
let oldAction;
let newActionId;

try {
  await connectDB();

  user = await User.create({
    memberId: `TEMP-INVALIDATE-${suffix}`,
    name: "Temporary Promotion Test",
    block: "A",
    room: "TEMP",
    monthlyRent: 0,
    joinedAt: new Date(),
    status: "active"
  });

  actor = await Account.create({
    loginId: `temp-promotion-actor-${suffix}`,
    passwordHash: "temporary-test-hash",
    role: "admin",
    managedBlocks: [],
    isActive: true
  });

  target = await Account.create({
    loginId: `temp-promotion-target-${suffix}`,
    passwordHash: "temporary-test-hash",
    user: user._id,
    role: "member",
    managedBlocks: ["A"],
    isActive: true
  });

  // Simulate an older pending action for this Member.
  oldAction = await AdminAction.create({
    actionType: "self_demoted",
    actor: target._id,
    target: target._id,
    roleBeforeChange: "admin",
    roleAfterChange: "member",
    blocksBeforeChange: ["A"],
    status: "pending",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  });

  const result = await grantAdminRole({
    actorId: actor._id,
    targetAccountId: target._id
  });

  newActionId = result.actionId;

  const updatedOldAction = await AdminAction.findById(oldAction._id);
  const updatedNewAction = await AdminAction.findById(newActionId);
  const updatedTarget = await Account.findById(target._id);

  console.log("\nPromotion Successful:", result.success);
  console.log("Old Action Status:", updatedOldAction.status);
  console.log("New Action Status:", updatedNewAction.status);
  console.log("Target Role:", updatedTarget.role);

  if (
    result.success === true &&
    updatedOldAction.status === "expired" &&
    updatedNewAction.status === "pending" &&
    updatedTarget.role === "admin"
  ) {
    console.log("\nAdmin Promotion Action Invalidation Test Passed!");
  } else {
    throw new Error("Admin Promotion Action Invalidation Test Failed");
  }

} catch (error) {
  console.error("\nTest Failed:", error.message);
  process.exitCode = 1;

} finally {
  if (actor?._id) {
    await AdminAction.deleteMany({
      $or: [
        { actor: actor._id },
        { target: actor._id }
      ]
    });
    await Account.deleteOne({ _id: actor._id });
  }

  if (target?._id) {
    await AdminAction.deleteMany({
      $or: [
        { actor: target._id },
        { target: target._id }
      ]
    });
    await Account.deleteOne({ _id: target._id });
  }

  if (user?._id) {
    await User.deleteOne({ _id: user._id });
  }

  console.log("Temporary Test Data Cleaned");

  await mongoose.disconnect();
  console.log("MongoDB Disconnected");
}
