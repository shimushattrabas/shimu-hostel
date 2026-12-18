/**
 * SAFE FIRST REAL ADMIN SETUP (NO TRANSACTIONS)
 *
 * Default: DRY RUN. Prints eligible active real members and, when a target is
 * supplied, the exact planned change. Nothing is written.
 *
 * Promote: node src/scripts/createRealAdmin.js --member-id <MEMBER_ID> --login-id <LOGIN_ID> --apply
 * Bootstrap: node src/scripts/createRealAdmin.js --bootstrap --apply
 *
 * Bootstrap creates the exact first real Admin profile and linked Account when
 * neither exists. The password is read only from ADMIN_PASSWORD.
 *
 * Architecture followed:
 * - Admin is an Account role, not a standalone Admin user.
 * - The Admin Account stays linked to an existing active real User so the
 *   existing /api/auth/me and Admin Dashboard data checks keep working.
 * - No demo User/Account is ever promoted.
 * - No password, hash, connection string, or secret is printed.
 */
import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import { hashPassword } from "../utils/password.js";

const APPLY = process.argv.includes("--apply");
const BOOTSTRAP = process.argv.includes("--bootstrap");

const parseOptions = (argv) => {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--") || arg === "--apply") continue;

    const [rawKey, inlineValue] = arg.slice(2).split("=");
    const key = rawKey.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

    if (inlineValue !== undefined) {
      options[key] = inlineValue;
    } else if (argv[index + 1] && !argv[index + 1].startsWith("--")) {
      options[key] = argv[index + 1];
      index += 1;
    } else {
      options[key] = "";
    }
  }
  return options;
};

const OPTIONS = parseOptions(process.argv.slice(2));
const MEMBER_ID = OPTIONS.memberId ? OPTIONS.memberId.trim() : "";
const LOGIN_ID = OPTIONS.loginId ? OPTIONS.loginId.trim().toLowerCase() : "";

// Exact first real Admin identity. The password is intentionally NOT included.
const BOOTSTRAP_TARGET = {
  user: {
    memberId: "SH-1001",
    name: "Muhammad Yeasin Arafat",
    phone: "",
    parentPhone: "",
    block: "B",
    room: "03",
    monthlyRent: 1300,
    joinedAt: new Date(),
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
    role: "admin",
    managedBlocks: [],
    isActive: true,
    isDemo: false,
    mustChangePassword: false,
  },
};

const userSummary = (user) => ({
  id: String(user._id),
  memberId: user.memberId,
  name: user.name,
  block: user.block,
  room: user.room,
  status: user.status,
  isDemo: user.isDemo,
});

const accountSummary = (account) => ({
  id: String(account._id),
  loginId: account.loginId,
  role: account.role,
  userId: String(account.user),
  managedBlocks: account.managedBlocks || [],
  isActive: account.isActive,
  isDemo: account.isDemo,
  mustChangePassword: account.mustChangePassword,
});

const listEligibleMembers = async () => {
  const users = await User.find({ isDemo: false, status: "active" })
    .select("memberId name block room status isDemo")
    .lean();

  const accounts = users.length
    ? await Account.find({
        user: { $in: users.map((user) => new mongoose.Types.ObjectId(String(user._id))) },
      })
        .select("loginId role isActive isDemo user managedBlocks")
        .lean()
    : [];

  const byUser = new Map(accounts.map((account) => [String(account.user), account]));

  return users.map((user) => ({
    user: userSummary(user),
    account: byUser.has(String(user._id)) ? accountSummary(byUser.get(String(user._id))) : null,
  }));
};

const inspectTarget = async () => {
  const conflicts = [];

  if (!MEMBER_ID || !LOGIN_ID) {
    conflicts.push("Both --member-id and --login-id are required to evaluate a specific target.");
    return { action: "abort", conflicts };
  }

  const [users, accounts] = await Promise.all([
    User.find({ memberId: MEMBER_ID }).lean(),
    Account.find({ loginId: LOGIN_ID }).lean(),
  ]);

  if (users.length !== 1) {
    conflicts.push(`Expected exactly 1 User with memberId '${MEMBER_ID}', found ${users.length}.`);
    return { action: "abort", conflicts };
  }
  if (accounts.length > 1) {
    conflicts.push(`Expected at most 1 Account with loginId '${LOGIN_ID}', found ${accounts.length}.`);
    return { action: "abort", conflicts };
  }

  const user = users[0];
  const account = accounts[0] || null;

  if (user.isDemo !== false) {
    conflicts.push(`User '${MEMBER_ID}' is a Demo User and cannot be promoted.`);
  }
  if (user.status !== "active") {
    conflicts.push(`User '${MEMBER_ID}' status is '${user.status}'; an active real member is required.`);
  }

  if (account) {
    if (account.isDemo !== false) {
      conflicts.push(`Account '${LOGIN_ID}' is a Demo Account and cannot be promoted.`);
    }
    if (!account.isActive) {
      conflicts.push(`Account '${LOGIN_ID}' is inactive and cannot authenticate.`);
    }
    if (String(account.user) !== String(user._id)) {
      conflicts.push(
        `Account '${LOGIN_ID}' is linked to a different User than memberId '${MEMBER_ID}'.`
      );
    }

    if (conflicts.length === 0) {
      if (account.role === "admin") {
        return { user, account, action: "no_change_admin", conflicts };
      }
      if (account.role === "member") {
        return { user, account, action: "promote_existing_account", conflicts };
      }
      conflicts.push(
        `Account '${LOGIN_ID}' already has role '${account.role}'. Refusing to silently change it.`
      );
    }
    return { user, account, action: "abort", conflicts };
  }

  const linkedAccount = await Account.findOne({ user: new mongoose.Types.ObjectId(String(user._id)) })
    .select("loginId role isActive isDemo")
    .lean();

  if (linkedAccount) {
    conflicts.push(
      `User '${MEMBER_ID}' already has linked Account '${linkedAccount.loginId}'. ` +
        "Refusing to create a duplicate linked Account."
    );
  }

  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 8) {
    conflicts.push(
      "ADMIN_PASSWORD (minimum 8 characters) is required when creating a new linked Admin Account."
    );
  }

  return {
    user,
    account: null,
    action: conflicts.length === 0 ? "create_linked_admin_account" : "abort",
    conflicts,
  };
};

const printCandidates = async () => {
  const candidates = await listEligibleMembers();
  console.log(`MODE: ${APPLY ? "APPLY" : "DRY RUN (read-only)"}`);
  console.log("\n=== ELIGIBLE ACTIVE REAL MEMBERS ===");
  console.log(JSON.stringify(candidates, null, 2));
  console.log(
    "\nNo target selected. Re-run with --member-id <MEMBER_ID> --login-id <LOGIN_ID> to inspect a specific promotion."
  );
  console.log("No database changes were made.");
};

const printTargetReport = ({ user, account, action, conflicts }) => {
  console.log(`MODE: ${APPLY ? "APPLY" : "DRY RUN (read-only)"}`);
  console.log("\n=== VERIFIED TARGET ===");
  console.log(JSON.stringify({
    requested: { memberId: MEMBER_ID, loginId: LOGIN_ID },
    user: user ? userSummary(user) : null,
    account: account ? accountSummary(account) : null,
  }, null, 2));

  console.log("\n=== PLANNED ACTION ===");
  console.log(JSON.stringify({
    action,
    detail: {
      promote_existing_account: "Set the verified member Account role to admin and clear managedBlocks. Preserve the User, passwordHash, and all other Account fields.",
      create_linked_admin_account: "Create a new non-demo admin Account linked to the verified existing User. No User profile will be created or changed.",
      no_change_admin: "Target is already an admin. No change is required.",
      abort: "Conflicts detected. No change will be made.",
    }[action] || "Unknown action.",
  }, null, 2));

  console.log("\n=== CONFLICTS / RISKS ===");
  console.log(conflicts.length === 0 ? "None detected." : conflicts.join("\n"));
};

const applyPromotion = async ({ user, account }) => {
  const result = await Account.updateOne(
    {
      _id: new mongoose.Types.ObjectId(String(account._id)),
      loginId: LOGIN_ID,
      user: new mongoose.Types.ObjectId(String(user._id)),
      isDemo: false,
      isActive: true,
      role: "member",
    },
    { $set: { role: "admin", managedBlocks: [] } }
  );

  if (result.matchedCount !== 1 || result.modifiedCount !== 1) {
    throw new Error("Promotion was not confirmed by the guarded update. No further changes were made.");
  }
};

const applyCreation = async ({ user }) => {
  const [duplicateLogin, duplicateLinkedUser] = await Promise.all([
    Account.findOne({ loginId: LOGIN_ID }).select("_id").lean(),
    Account.findOne({ user: new mongoose.Types.ObjectId(String(user._id)) }).select("_id").lean(),
  ]);

  if (duplicateLogin || duplicateLinkedUser) {
    throw new Error("Duplicate Account conflict detected before creation. No changes were made.");
  }

  const passwordHash = await hashPassword(process.env.ADMIN_PASSWORD);
  await Account.create({
    loginId: LOGIN_ID,
    passwordHash,
    user: new mongoose.Types.ObjectId(String(user._id)),
    role: "admin",
    managedBlocks: [],
    isActive: true,
    isDemo: false,
    mustChangePassword: true,
  });
};

const inspectBootstrap = async () => {
  const conflicts = [];

  if (MEMBER_ID && MEMBER_ID !== BOOTSTRAP_TARGET.user.memberId) {
    conflicts.push(
      `--member-id '${MEMBER_ID}' does not match the bootstrap target '${BOOTSTRAP_TARGET.user.memberId}'.`
    );
  }
  if (LOGIN_ID && LOGIN_ID !== BOOTSTRAP_TARGET.account.loginId) {
    conflicts.push(
      `--login-id '${LOGIN_ID}' does not match the bootstrap target '${BOOTSTRAP_TARGET.account.loginId}'.`
    );
  }

  const plannedUserId = new mongoose.Types.ObjectId();
  const plannedAccountId = new mongoose.Types.ObjectId();

  try {
    await new User({ _id: plannedUserId, ...BOOTSTRAP_TARGET.user }).validate();
    await new Account({
      _id: plannedAccountId,
      ...BOOTSTRAP_TARGET.account,
      passwordHash: "__schema_validation_placeholder__",
      user: plannedUserId,
    }).validate();
  } catch (error) {
    conflicts.push(`Schema validation failed for the planned records: ${error.message}`);
  }

  const [users, accounts, existingUserId, existingAccountId] = await Promise.all([
    User.find({ memberId: BOOTSTRAP_TARGET.user.memberId })
      .select("memberId name status isDemo")
      .lean(),
    Account.find({ loginId: BOOTSTRAP_TARGET.account.loginId })
      .select("loginId role isDemo user")
      .lean(),
    User.exists({ _id: plannedUserId }),
    Account.exists({ _id: plannedAccountId }),
  ]);

  if (users.length > 0) {
    conflicts.push(
      `User '${BOOTSTRAP_TARGET.user.memberId}' already exists. Bootstrap will not modify an existing member; use the promotion flow instead.`
    );

    const linkedAccounts = await Account.find({
      user: new mongoose.Types.ObjectId(String(users[0]._id)),
    })
      .select("loginId role isDemo")
      .lean();

    if (linkedAccounts.length > 0) {
      conflicts.push(
        `Existing linked Account(s) found for memberId '${BOOTSTRAP_TARGET.user.memberId}': ${linkedAccounts
          .map((account) => account.loginId)
          .join(", ")}.`
      );
    }
  }

  if (accounts.length > 0) {
    conflicts.push(
      `Account '${BOOTSTRAP_TARGET.account.loginId}' already exists. Bootstrap will not overwrite an existing Account.`
    );
  }
  if (existingUserId) {
    conflicts.push(`Planned User ObjectId '${String(plannedUserId)}' is already in use.`);
  }
  if (existingAccountId) {
    conflicts.push(`Planned Account ObjectId '${String(plannedAccountId)}' is already in use.`);
  }
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 8) {
    conflicts.push("ADMIN_PASSWORD (minimum 8 characters) is required for bootstrap. It will not be printed.");
  }

  return {
    action: conflicts.length === 0 ? "bootstrap_user_and_account" : "abort",
    conflicts,
    plannedUserId,
    plannedAccountId,
  };
};

const printBootstrapReport = (report) => {
  console.log(`MODE: ${APPLY ? "APPLY" : "DRY RUN (read-only)"}`);

  console.log("\n=== EXACT PLANNED USER CREATION ===");
  console.log(JSON.stringify({
    _id: String(report.plannedUserId),
    ...BOOTSTRAP_TARGET.user,
    joinedAt: new Date(BOOTSTRAP_TARGET.user.joinedAt).toISOString(),
  }, null, 2));

  console.log("\n=== EXACT PLANNED ACCOUNT CREATION ===");
  console.log(JSON.stringify({
    _id: String(report.plannedAccountId),
    loginId: BOOTSTRAP_TARGET.account.loginId,
    role: BOOTSTRAP_TARGET.account.role,
    user: String(report.plannedUserId),
    managedBlocks: BOOTSTRAP_TARGET.account.managedBlocks,
    isActive: BOOTSTRAP_TARGET.account.isActive,
    isDemo: BOOTSTRAP_TARGET.account.isDemo,
    mustChangePassword: BOOTSTRAP_TARGET.account.mustChangePassword,
    passwordHash: "[generated from ADMIN_PASSWORD; never printed]",
  }, null, 2));

  console.log("\n=== PLANNED ACTION ===");
  console.log(JSON.stringify({
    action: report.action,
    detail: report.action === "bootstrap_user_and_account"
      ? "Create only the planned User and linked Admin Account. No existing record will be modified."
      : "Conflicts detected. No records will be created.",
  }, null, 2));

  console.log("\n=== CONFLICTS / RISKS ===");
  console.log(report.conflicts.length === 0 ? "None detected." : report.conflicts.join("\n"));
};

const applyBootstrap = async (report) => {
  const [duplicateUser, duplicateAccount, existingUserId, existingAccountId] = await Promise.all([
    User.findOne({ memberId: BOOTSTRAP_TARGET.user.memberId }).select("_id").lean(),
    Account.findOne({ loginId: BOOTSTRAP_TARGET.account.loginId }).select("_id").lean(),
    User.exists({ _id: report.plannedUserId }),
    Account.exists({ _id: report.plannedAccountId }),
  ]);

  if (duplicateUser || duplicateAccount || existingUserId || existingAccountId) {
    throw new Error("Duplicate conflict detected immediately before bootstrap. No changes were made.");
  }

  let createdUser = null;
  try {
    createdUser = await User.create({
      _id: report.plannedUserId,
      ...BOOTSTRAP_TARGET.user,
    });
  } catch (error) {
    throw new Error(`User creation failed. No records were created. ${error.message}`);
  }

  try {
    const passwordHash = await hashPassword(process.env.ADMIN_PASSWORD);
    await Account.create({
      _id: report.plannedAccountId,
      ...BOOTSTRAP_TARGET.account,
      passwordHash,
      user: createdUser._id,
    });
  } catch (error) {
    const rollback = await User.deleteOne({
      _id: createdUser._id,
      memberId: BOOTSTRAP_TARGET.user.memberId,
      isDemo: false,
    });

    if (rollback.deletedCount !== 1) {
      throw new Error(
        `Account creation failed and compensating rollback was not confirmed for newly created User '${String(createdUser._id)}'. MANUAL INSPECTION REQUIRED. Original error: ${error.message}`
      );
    }

    throw new Error(
      `Account creation failed. Compensating rollback deleted only the newly created User '${String(createdUser._id)}'. Original error: ${error.message}`
    );
  }
};

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured. No database action was attempted.");
  }

  await mongoose.connect(process.env.MONGODB_URI);

  if (BOOTSTRAP) {
    const bootstrapReport = await inspectBootstrap();
    printBootstrapReport(bootstrapReport);

    if (APPLY) {
      if (bootstrapReport.conflicts.length > 0) {
        throw new Error("Apply aborted: unresolved bootstrap conflicts detected. No changes were made.");
      }
      await applyBootstrap(bootstrapReport);
      console.log("\n=== APPLY RESULT: bootstrap_user_and_account ===");
      console.log("Real Admin User and linked Account were created.");
      console.log("No password, hash, or secret was printed.");
    } else {
      console.log("\nDry run only. Re-run with --bootstrap --apply after reviewing this report.");
    }
    return;
  }

  if (!MEMBER_ID && !LOGIN_ID) {
    await printCandidates();
    console.log("\nTo bootstrap the exact first real Admin, use --bootstrap.");
    return;
  }

  const report = await inspectTarget();
  printTargetReport(report);

  if (APPLY) {
    if (report.conflicts.length > 0) {
      throw new Error("Apply aborted: unresolved conflicts detected. No changes were made.");
    }
    if (report.action === "abort") {
      throw new Error("Apply aborted: target is not eligible. No changes were made.");
    }

    if (report.action === "promote_existing_account") {
      await applyPromotion(report);
    } else if (report.action === "create_linked_admin_account") {
      await applyCreation(report);
    }

    console.log(`\n=== APPLY RESULT: ${report.action} ===`);
    console.log("Admin Account is ready for /api/auth/login and /api/auth/me.");
    console.log("No password, hash, or secret was printed.");
  } else {
    console.log("\nDry run only. Re-run with --apply after reviewing this report.");
  }
};

try {
  await run();
} catch (error) {
  console.error("Admin setup failed safely:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
