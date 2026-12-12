import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import { hashPassword } from "../utils/password.js";

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const loginId = "pennywise";

    // Never overwrite an existing account
    const existingAccount = await Account.findOne({ loginId });

    if (existingAccount) {
      throw new Error(
        "Login ID pennywise already exists. No changes made."
      );
    }

    const password = "PennyWiseTemp123!";

    await Account.create({
      loginId,
      passwordHash: await hashPassword(password),
      role: "admin",
      managedBlocks: [],
      mustChangePassword: false,
      isActive: true,
      isDemo: true
    });

    console.log("Temporary Admin Created Successfully!");
    console.log({
      name: "PennyWise",
      loginId: "pennywise",
      role: "admin",
      isDemo: true
    });

  } catch (error) {
    console.error("Setup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

run();
