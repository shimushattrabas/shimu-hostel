import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import { hashPassword } from "../utils/password.js";

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const loginId = "temp-member-creation-admin";

    // Remove only this test account if it already exists
    await Account.deleteMany({ loginId });

    await Account.create({
      loginId,
      passwordHash: await hashPassword(
        "TempCreationAdmin123!"
      ),
      role: "admin",
      managedBlocks: [],
      mustChangePassword: false,
      isActive: true,
      isDemo: false
    });

    console.log("Temporary Member Creation Admin Created!");
    console.log("Login ID:", loginId);
    console.log("Password: TempCreationAdmin123!");

  } catch (error) {
    console.error("Setup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

run();
