import "dotenv/config";
import mongoose from "mongoose";

import User from "../models/User.js";
import Account from "../models/Account.js";
import { hashPassword } from "../utils/password.js";

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const loginId = "temp-permission-member";
    const memberId = "TEMP-PERMISSION-MEMBER";

    await Account.deleteMany({ loginId });
    await User.deleteMany({ memberId });

    const user = await User.create({
      memberId,
      name: "Temporary Permission Test Member",
      block: "A",
      room: "TEST-ROOM",
      monthlyRent: 0,
      joinedAt: new Date(),
      status: "active"
    });

    await Account.create({
      loginId,
      passwordHash: await hashPassword("TempPermissionMember123!"),
      user: user._id,
      role: "member",
      mustChangePassword: false
    });

    console.log("Temporary Permission Test Member Created!");

  } catch (error) {
    console.error("Setup Failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

run();
