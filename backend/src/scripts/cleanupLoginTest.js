import "dotenv/config";

import mongoose from "mongoose";

import User from "../models/User.js";
import Account from "../models/Account.js";

const cleanup = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const accounts = await Account.deleteMany({
      loginId: {
        $in: ["temp-member-login", "temp-admin-login"]
      }
    });

    const users = await User.deleteMany({
      memberId: "TEMP-LOGIN-MEMBER"
    });

    console.log("Temporary Test Data Cleanup Completed!");
    console.log("Accounts Deleted:", accounts.deletedCount);
    console.log("Users Deleted:", users.deletedCount);

  } catch (error) {
    console.error("Cleanup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
    console.log("MongoDB Disconnected");
  }
};

cleanup();
