import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const loginIds = [
      "pennywise",
      "temp-list-member"
    ];

    const accounts = await Account.find({
      loginId: { $in: loginIds }
    }).select("_id");

    const accountIds = accounts.map(account => account._id);

    const actions = await AdminAction.deleteMany({
      $or: [
        { actor: { $in: accountIds } },
        { target: { $in: accountIds } }
      ]
    });

    const accountResult = await Account.deleteMany({
      loginId: { $in: loginIds }
    });

    const userResult = await User.deleteMany({
      memberId: "TEMP-LIST-001"
    });

    console.log("Member List Test Cleanup Completed!");

    console.log({
      deletedAccounts: accountResult.deletedCount,
      deletedUsers: userResult.deletedCount,
      deletedAdminActions: actions.deletedCount
    });

  } catch (error) {
    console.error("Cleanup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

run();
