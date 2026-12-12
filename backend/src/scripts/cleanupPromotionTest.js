import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const testLoginIds = [
      "temp-promotion-admin",
      "temp-promotion-member",
      "temp-permission-member"
    ];

    const testMemberIds = [
      "TEMP-PROMOTION-MEMBER",
      "TEMP-PERMISSION-MEMBER"
    ];

    // Find only the specified temporary Accounts
    const accounts = await Account.find({
      loginId: { $in: testLoginIds }
    }).select("_id loginId");

    const accountIds = accounts.map(account => account._id);

    // Remove AdminAction records associated with these Accounts
    const actionResult = await AdminAction.deleteMany({
      $or: [
        { actor: { $in: accountIds } },
        { target: { $in: accountIds } }
      ]
    });

    // Remove only the specified temporary Accounts
    const accountResult = await Account.deleteMany({
      loginId: { $in: testLoginIds }
    });

    // Remove only the specified temporary User profiles
    const userResult = await User.deleteMany({
      memberId: { $in: testMemberIds }
    });

    console.log("\nTemporary Promotion Test Data Cleanup Complete!\n");

    console.log("Accounts removed:", accountResult.deletedCount);
    console.log("User profiles removed:", userResult.deletedCount);
    console.log("AdminAction records removed:", actionResult.deletedCount);

  } catch (error) {
    console.error("Cleanup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

run();
