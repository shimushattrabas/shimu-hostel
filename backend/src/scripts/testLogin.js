import "dotenv/config";

import mongoose from "mongoose";

import User from "../models/User.js";
import Account from "../models/Account.js";
import { hashPassword } from "../utils/password.js";

const runTestSetup = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected");

    // Unique temporary IDs
    const testMemberId = "TEMP-LOGIN-MEMBER";
    const testMemberLogin = "temp-member-login";
    const testAdminLogin = "temp-admin-login";

    // Remove leftovers from an interrupted previous test
    await Account.deleteMany({
      loginId: {
        $in: [testMemberLogin, testAdminLogin]
      }
    });

    await User.deleteMany({
      memberId: testMemberId
    });

    // Create temporary Member
    const member = await User.create({
      memberId: testMemberId,
      name: "Temporary Test Member",
      block: "A",
      room: "TEST-ROOM",
      monthlyRent: 0,
      joinedAt: new Date(),
      status: "active"
    });

    // Create temporary Member Account
    const memberAccount = await Account.create({
      loginId: testMemberLogin,
      passwordHash: await hashPassword("TempMember123!"),
      user: member._id,
      role: "member",
      mustChangePassword: false
    });

    // Create temporary Admin Account
    const adminAccount = await Account.create({
      loginId: testAdminLogin,
      passwordHash: await hashPassword("TempAdmin123!"),
      role: "admin",
      mustChangePassword: false
    });

    console.log("\nTemporary Test Accounts Created Successfully!");

    console.log("\nMember Test Login:");
    console.log("Login ID:", memberAccount.loginId);
    console.log("Password: TempMember123!");

    console.log("\nAdmin Test Login:");
    console.log("Login ID:", adminAccount.loginId);
    console.log("Password: TempAdmin123!");

    console.log("\nIMPORTANT: These are temporary test credentials.");
    console.log("Do not use them as real accounts.");

  } catch (error) {
    console.error("Test Setup Failed:", error.message);

    // If setup fails partway through, remove only our test records
    await Account.deleteMany({
      loginId: {
        $in: ["temp-member-login", "temp-admin-login"]
      }
    });

    await User.deleteMany({
      memberId: "TEMP-LOGIN-MEMBER"
    });

    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
    console.log("\nMongoDB Disconnected");
  }
};

runTestSetup();
