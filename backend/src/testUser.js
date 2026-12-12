import mongoose from "mongoose";
import "dotenv/config";

import User from "./models/User.js";

const testUser = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected!");

    const user = new User({
      memberId: "SH-TEST-001",
      name: "Test Member",
      phone: "01700000000",
      parentPhone: "01800000000",
      block: "A",
      room: "101",
      monthlyRent: 2500,
      joinedAt: new Date("2026-01-01")
    });

    await user.validate();

    console.log("User Validation Successful!");
    console.log(user);

  } catch (error) {
    console.error("Validation Failed:", error.message);

  } finally {
    await mongoose.disconnect();
  }
};

testUser();
