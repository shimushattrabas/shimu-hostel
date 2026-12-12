import mongoose from "mongoose";

import AdminAction from "../models/AdminAction.js";

const testAdminAction = async () => {
  try {
    const actorId = new mongoose.Types.ObjectId();
    const targetId = new mongoose.Types.ObjectId();

    // Test 1: Admin grants Admin permission
    const grantAction = new AdminAction({
      actionType: "admin_granted",
      actor: actorId,
      target: targetId,
      roleBeforeChange: "member",
      roleAfterChange: "admin",
      blocksBeforeChange: [],
      status: "pending",
      expiresAt: new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      )
    });

    await grantAction.validate();

    console.log("Test 1 Passed: Admin Grant Action Valid");

    // Test 2: Admin voluntarily gives up Admin permission
    const demotionAction = new AdminAction({
      actionType: "self_demoted",
      actor: actorId,
      target: actorId,
      roleBeforeChange: "admin",
      roleAfterChange: "member",
      blocksBeforeChange: [],
      status: "pending",
      expiresAt: new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      )
    });

    await demotionAction.validate();

    console.log("Test 2 Passed: Self Demotion Action Valid");

    // Test 3: Invalid action type
    const invalidAction = new AdminAction({
      actionType: "admin_removed",
      actor: actorId,
      target: targetId,
      roleBeforeChange: "admin",
      roleAfterChange: "member",
      expiresAt: new Date()
    });

    try {
      await invalidAction.validate();
      throw new Error("Invalid action type was accepted");
    } catch (error) {
      if (error.name !== "ValidationError") {
        throw error;
      }

      console.log("Test 3 Passed: Invalid Action Type Rejected");
    }

    // Test 4: Invalid status
    const invalidStatus = new AdminAction({
      actionType: "admin_granted",
      actor: actorId,
      target: targetId,
      roleBeforeChange: "member",
      roleAfterChange: "admin",
      status: "cancelled",
      expiresAt: new Date()
    });

    try {
      await invalidStatus.validate();
      throw new Error("Invalid status was accepted");
    } catch (error) {
      if (error.name !== "ValidationError") {
        throw error;
      }

      console.log("Test 4 Passed: Invalid Status Rejected");
    }

    console.log("\nAll AdminAction Tests Passed!");

  } catch (error) {
    console.error("AdminAction Test Failed:", error.message);
    process.exitCode = 1;
  }
};

testAdminAction();
