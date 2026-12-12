import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const testLoginIds = [
      "temp-member-creation-admin",
      "temp-created-member-001"
    ];

    const testAccounts = await Account.find({
      loginId: { $in: testLoginIds }
    }).select("_id");

    const accountIds = testAccounts.map(account => account._id);

    const actionResult = await AdminAction.deleteMany({
      $or: [
        { actor: { $in: accountIds } },
        { target: { $in: accountIds } }
      ]
    });

    const accountResult = await Account.deleteMany({
      loginId: { $in: testLoginIds }
    });

    const userResult = await User.deleteMany({
      memberId: "TEMP-CREATE-001"
    });

    console.log("Temporary Test Data Cleanup Completed!");

    console.log({
      deletedAccounts: accountResult.deletedCount,
      deletedUsers: userResult.deletedCount,
      deletedAdminActions: actionResult.deletedCount
    });

  } catch (error) {
    console.error("Cleanup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

run();
