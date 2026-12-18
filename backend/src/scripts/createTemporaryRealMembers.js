/**
 * ONE-TIME TEMPORARY MANUAL UTILITY (DO NOT RUN AUTOMATICALLY)
 *
 * Purpose:
 * - Create exactly two real (non-demo) hostel accounts in MongoDB:
 *   1) Muhammad Yeasin Arafat (member, SH-1001 / muhammad)
 *   2) Immam Mottaki Onu (manager, SH-1002 / imam)
 *
 * Safety:
 * - Does NOT modify existing users/accounts.
 * - Does NOT delete any database records (except compensating rollback of a User
 *   created by THIS run if its linked Account creation fails).
 * - Checks all target memberIds and loginIds for conflicts before any writes.
 * - Uses existing Mongoose schemas/validation and existing bcrypt hashing.
 * - No MongoDB transaction dependency (compatible with non-transaction Atlas setups).
 * - Does NOT print or expose database connection strings or secrets.
 *
 * Manual run (after reviewing this file and setting backend/.env MONGODB_URI locally):
 *   cd backend
 *   node src/scripts/createTemporaryRealMembers.js
 */
import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import { hashPassword } from "../utils/password.js";

const MEMBERS_TO_CREATE = [
  {
    user: {
      memberId: "SH-1001",
      name: "Muhammad Yeasin Arafat",
      phone: "",
      parentPhone: "",
      block: "A",
      room: "101",
      monthlyRent: 3000,
      joinedAt: new Date("2026-01-01T00:00:00.000Z"),
      status: "active",
      isDemo: false,
      showName: true,
      showPhone: false,
      showBlock: true,
      showRoom: true,
      profileImage: "",
      coverImage: "",
    },
    account: {
      loginId: "muhammad",
      // Temporary testing password (intentional). Hashed with existing bcrypt logic before save.
      plainPassword: "password",
      role: "member",
      managedBlocks: [],
      mustChangePassword: true,
      isActive: true,
      isDemo: false,
    },
  },
  {
    user: {
      memberId: "SH-1002",
      name: "Immam Mottaki Onu",
      phone: "",
      parentPhone: "",
      block: "A",
      room: "102",
      monthlyRent: 3000,
      joinedAt: new Date("2026-01-01T00:00:00.000Z"),
      status: "active",
      isDemo: false,
      showName: true,
      showPhone: false,
      showBlock: true,
      showRoom: true,
      profileImage: "",
      coverImage: "",
    },
    account: {
      loginId: "imam",
      // Temporary testing password (intentional). Hashed with existing bcrypt logic before save.
      plainPassword: "password",
      role: "manager",
      managedBlocks: ["A", "B"],
      mustChangePassword: true,
      isActive: true,
      isDemo: false,
    },
  },
];

const collectConflicts = async () => {
  const memberIds = MEMBERS_TO_CREATE.map((entry) => entry.user.memberId);
  const loginIds = MEMBERS_TO_CREATE.map((entry) => entry.account.loginId);

  const [existingUsers, existingAccounts] = await Promise.all([
    User.find({ memberId: { $in: memberIds } })
      .select("_id memberId name status isDemo")
      .lean(),
    Account.find({ loginId: { $in: loginIds } })
      .select("_id loginId role isActive isDemo user")
      .lean(),
  ]);

  const conflicts = [];

  for (const user of existingUsers) {
    conflicts.push({
      type: "memberId",
      value: user.memberId,
      detail: `User already exists for memberId '${user.memberId}' (status=${user.status}, isDemo=${user.isDemo}).`,
    });
  }

  for (const account of existingAccounts) {
    conflicts.push({
      type: "loginId",
      value: account.loginId,
      detail: `Account already exists for loginId '${account.loginId}' (role=${account.role}, isActive=${account.isActive}, isDemo=${account.isDemo}).`,
    });
  }

  return conflicts;
};

const validatePlannedDocs = async () => {
  for (const entry of MEMBERS_TO_CREATE) {
    try {
      await new User(entry.user).validate();
    } catch (error) {
      throw new Error(
        `User schema validation failed for ${entry.user.memberId}: ${error.message}`
      );
    }

    // passwordHash is required on Account; use a placeholder for schema-shape validation only.
    try {
      await new Account({
        ...entry.account,
        passwordHash: "__placeholder_hash_for_validation_only__",
        user: new mongoose.Types.ObjectId(),
      }).validate();
    } catch (error) {
      throw new Error(
        `Account schema validation failed for ${entry.account.loginId}: ${error.message}`
      );
    }
  }
};

const createAccountsWithoutTransaction = async () => {
  const summary = [];

  for (const entry of MEMBERS_TO_CREATE) {
    let createdUser = null;

    try {
      // Create User first (as required). No pre-existing records are modified/deleted.
      createdUser = await User.create(entry.user);
    } catch (error) {
      throw new Error(
        `Failed creating User for memberId '${entry.user.memberId}': ${error.message}. ` +
          "No User was created for this entry by this script. " +
          (summary.length > 0
            ? `Accounts already created before this failure: ${JSON.stringify(summary.map((s) => ({ memberId: s.memberId, loginId: s.loginId })))}.`
            : "No records were created before this failure.")
      );
    }

    try {
      const passwordHash = await hashPassword(entry.account.plainPassword);

      const createdAccount = await Account.create({
        loginId: entry.account.loginId,
        passwordHash,
        user: createdUser._id,
        role: entry.account.role,
        managedBlocks: entry.account.managedBlocks,
        mustChangePassword: entry.account.mustChangePassword,
        isActive: entry.account.isActive,
        isDemo: entry.account.isDemo,
      });

      summary.push({
        memberId: createdUser.memberId,
        name: createdUser.name,
        loginId: createdAccount.loginId,
        role: createdAccount.role,
        managedBlocks: createdAccount.managedBlocks,
        block: createdUser.block,
        room: createdUser.room,
        monthlyRent: createdUser.monthlyRent,
        status: createdUser.status,
        isDemo: createdAccount.isDemo,
        mustChangePassword: createdAccount.mustChangePassword,
        userId: String(createdUser._id),
        accountId: String(createdAccount._id),
        linked: String(createdAccount.user) === String(createdUser._id),
      });
    } catch (error) {
      // Compensating rollback: delete ONLY the User just created by this run.
      const orphanInfo = {
        model: "User",
        id: String(createdUser._id),
        memberId: createdUser.memberId,
        name: createdUser.name,
        loginIdForIntendedAccount: entry.account.loginId,
        isDemo: createdUser.isDemo,
        createdByThisRun: true,
      };

      let rollbackStatus = "not_attempted";
      let rollbackDetail = "";

      try {
        const deleted = await User.deleteOne({
          _id: createdUser._id,
          memberId: entry.user.memberId,
          isDemo: false,
        });

        if (deleted.deletedCount === 1) {
          rollbackStatus = "deleted_newly_created_user";
        } else {
          rollbackStatus = "rollback_not_confirmed";
          rollbackDetail = `Expected to delete 1 User but deletedCount=${deleted.deletedCount}.`;
        }
      } catch (rollbackError) {
        rollbackStatus = "rollback_failed";
        rollbackDetail = rollbackError.message;
      }

      const progressNote = summary.length > 0
        ? `Accounts already created before this failure: ${JSON.stringify(summary.map((s) => ({ memberId: s.memberId, loginId: s.loginId })))}.`
        : "No accounts were fully created before this failure.";

      if (rollbackStatus === "deleted_newly_created_user") {
        throw new Error(
          `Account creation failed for loginId '${entry.account.loginId}' after User '${entry.user.memberId}' was created. ` +
            `Compensating rollback deleted ONLY that newly created User (${orphanInfo.id}). ` +
            `${progressNote} ` +
            `Original error: ${error.message}`
        );
      }

      throw new Error(
        `Account creation failed for loginId '${entry.account.loginId}' after User '${entry.user.memberId}' was created. ` +
          `Automatic rollback ${rollbackStatus}. ` +
          `MANUAL INSPECTION REQUIRED for newly created record: ${JSON.stringify(orphanInfo)}. ` +
          `Rollback detail: ${rollbackDetail || "n/a"}. ` +
          `${progressNote} ` +
          `Original error: ${error.message}`
      );
    }
  }

  return summary;
};

const run = async () => {
  try {
    await validatePlannedDocs();

    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error("MONGODB_URI is not set. Aborting before any database mutation.");
    }

    // Connect without printing the URI/host/DB name.
    await mongoose.connect(mongoUri);

    // Conflict check BEFORE any writes (required).
    const conflicts = await collectConflicts();
    if (conflicts.length > 0) {
      console.error("Creation aborted due to conflict(s). No records were created or modified.");
      for (const conflict of conflicts) {
        console.error(`- ${conflict.detail}`);
      }
      process.exitCode = 1;
      return;
    }

    const summary = await createAccountsWithoutTransaction();

    console.log("Temporary real-member accounts created successfully (no-transaction mode).");
    console.log("Created accounts (no passwords/hashes/secrets shown):");
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    console.error("Temporary real-member creation failed safely.");
    console.error(`Reason: ${error.message}`);
    process.exitCode = 1;
  } finally {
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    } catch {
      // Ignore disconnect errors during failure handling.
    }
  }
};

run();
