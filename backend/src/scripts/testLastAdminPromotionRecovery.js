import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import { recoverAdminAction } from "../services/adminService.js";

const suffix = Date.now().toString();

let actor;
let target;
let actorUser;
let targetUser;
let action;

try {
  await connectDB();

  const existingAdminCount = await Account.countDocuments({
    role: "admin",
    isActive: true
  });

  if (existingAdminCount !== 0) {
    throw new Error(
      `Expected zero existing active Admins, found ${existingAdminCount}. Test stopped safely.`
    );
  }

  actorUser = await User.create({
    memberId: `TEMP-LAST-RECOVERY-A-${suffix}`,
    name: "Temporary Original Admin",
    block: "A",
    room: "TEMP-A",
    monthlyRent: 0,
    joinedAt: new Date(),
    status: "active"
  });

  targetUser = await User.create({
    memberId: `TEMP-LAST-RECOVERY-B-${suffix}`,
    name: "Temporary Promoted Admin",
    block: "B",
    room: "TEMP-B",
    monthlyRent: 0,
    joinedAt: new Date(),
    status: "active"
  });

  actor = await Account.create({
    loginId: `temp-last-recovery-actor-${suffix}`,
    passwordHash: "temporary-test-hash",
    user: actorUser._id,
    role: "member",
    managedBlocks: [],
    isActive: true
  });

  target = await Account.create({
    loginId: `temp-last-recovery-target-${suffix}`,
    passwordHash: "temporary-test-hash",
    user: targetUser._id,
    role: "admin",
    managedBlocks: [],
    isActive: true
  });

  action = await AdminAction.create({
    actionType: "admin_granted",
    actor: actor._id,
    target: target._id,
    roleBeforeChange: "member",
    roleAfterChange: "admin",
    blocksBeforeChange: ["B"],
    status: "pending",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  });

  let rejected = false;

  try {
    await recoverAdminAction({
      actorId: actor._id,
      actionId: action._id
    });
  } catch (error) {
    rejected = error.message.includes("last active Admin");
    console.log("\nRecovery Rejected:", error.message);
  }

  const updatedTarget = await Account.findById(target._id);
  const updatedAction = await AdminAction.findById(action._id);

  console.log("Recovery Rejected:", rejected);
  console.log("Target Role:", updatedTarget.role);
  console.log("Action Status:", updatedAction.status);

  if (
    rejected &&
    updatedTarget.role === "admin" &&
    updatedAction.status === "pending"
  ) {
    console.log("\nLast Admin Promotion Recovery Test Passed!");
  } else {
    throw new Error("Last Admin Promotion Recovery Test Failed");
  }

} catch (error) {
  console.error("\nTest Failed:", error.message);
  process.exitCode = 1;

} finally {
  if (action?._id) {
    await AdminAction.deleteOne({ _id: action._id });
  }

  if (actor?._id) {
    await Account.deleteOne({ _id: actor._id });
  }

  if (target?._id) {
    await Account.deleteOne({ _id: target._id });
  }

  if (actorUser?._id) {
    await User.deleteOne({ _id: actorUser._id });
  }

  if (targetUser?._id) {
    await User.deleteOne({ _id: targetUser._id });
  }

  console.log("Temporary Test Data Cleaned");

  await mongoose.disconnect();
  console.log("MongoDB Disconnected");
}
