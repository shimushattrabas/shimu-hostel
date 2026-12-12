import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import { recoverAdminAction } from "../services/adminService.js";

const suffix = Date.now().toString();

const actorLoginId = `temp-expiry-actor-${suffix}`;
const targetLoginId = `temp-expiry-target-${suffix}`;
const memberId = `TEMP-EXPIRY-MEMBER-${suffix}`;

let actor;
let target;
let user;
let action;

const cleanup = async () => {
  if (action?._id) {
    await AdminAction.deleteOne({ _id: action._id });
  }

  if (actor?._id) {
    await Account.deleteOne({ _id: actor._id });
  }

  if (target?._id) {
    await Account.deleteOne({ _id: target._id });
  }

  if (user?._id) {
    await User.deleteOne({ _id: user._id });
  }
};

try {
  await connectDB();

  user = await User.create({
    memberId,
    name: "Temporary Expiration Test",
    block: "A",
    room: "TEMP",
    monthlyRent: 0,
    joinedAt: new Date(),
    status: "active"
  });

  actor = await Account.create({
    loginId: actorLoginId,
    passwordHash: "temporary-test-hash",
    role: "admin",
    managedBlocks: [],
    isActive: true
  });

  target = await Account.create({
    loginId: targetLoginId,
    passwordHash: "temporary-test-hash",
    user: user._id,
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
    blocksBeforeChange: ["A"],
    status: "pending",
    expiresAt: new Date(Date.now() - 1000)
  });

  const result = await recoverAdminAction({
    actorId: actor._id,
    actionId: action._id
  });

  const updatedAction = await AdminAction.findById(action._id);
  const updatedTarget = await Account.findById(target._id);

  console.log("\nRecovery Result:", result.success);
  console.log("Recovery Message:", result.message);
  console.log("Action Status:", updatedAction.status);
  console.log("Target Role:", updatedTarget.role);

  if (
    result.success === false &&
    updatedAction.status === "expired" &&
    updatedTarget.role === "admin"
  ) {
    console.log("\nAdmin Recovery Expiration Test Passed!");
  } else {
    throw new Error("Admin Recovery Expiration Test Failed");
  }

} catch (error) {
  console.error("\nTest Failed:", error.message);
  process.exitCode = 1;

} finally {
  await cleanup();
  console.log("Temporary Test Data Cleaned");

  await mongoose.disconnect();
  console.log("MongoDB Disconnected");
}
