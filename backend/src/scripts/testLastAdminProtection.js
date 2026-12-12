import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

import { selfDemoteAdmin } from "../services/adminService.js";

const suffix = Date.now().toString();

const loginId = `temp-last-admin-${suffix}`;
const memberId = `TEMP-LAST-ADMIN-${suffix}`;

let admin;
let user;

try {
  await connectDB();

  // Existing temporary test accounts must not affect this test.
  const activeAdminCount = await Account.countDocuments({
    role: "admin",
    isActive: true
  });

  if (activeAdminCount !== 0) {
    throw new Error(
      `Expected zero existing active Admins, found ${activeAdminCount}. Test stopped safely.`
    );
  }

  user = await User.create({
    memberId,
    name: "Temporary Last Admin Test",
    block: "A",
    room: "TEMP",
    monthlyRent: 0,
    joinedAt: new Date(),
    status: "active"
  });

  admin = await Account.create({
    loginId,
    passwordHash: "temporary-test-hash",
    user: user._id,
    role: "admin",
    managedBlocks: ["A"],
    isActive: true
  });

  let rejected = false;

  try {
    await selfDemoteAdmin(admin._id);
  } catch (error) {
    rejected = error.message.includes("last active Admin");
    console.log("\nDemotion Rejected:", error.message);
  }

  const updatedAdmin = await Account.findById(admin._id);

  console.log("Demotion Rejected:", rejected);
  console.log("Admin Role:", updatedAdmin.role);

  if (rejected && updatedAdmin.role === "admin") {
    console.log("\nLast Admin Protection Test Passed!");
  } else {
    throw new Error("Last Admin Protection Test Failed");
  }

} catch (error) {
  console.error("\nTest Failed:", error.message);
  process.exitCode = 1;

} finally {
  if (admin?._id) {
    await AdminAction.deleteMany({
      $or: [
        { actor: admin._id },
        { target: admin._id }
      ]
    });

    await Account.deleteOne({ _id: admin._id });
  }

  if (user?._id) {
    await User.deleteOne({ _id: user._id });
  }

  console.log("Temporary Test Data Cleaned");

  await mongoose.disconnect();
  console.log("MongoDB Disconnected");
}
