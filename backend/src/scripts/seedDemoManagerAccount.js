/**
 * Development-only demo manager account seed script (SAFE).
 *
 * PURPOSE
 * - Create an isolated demo manager Account + linked demo User profile for
 *   manual Manager Dashboard testing. Uses real backend auth (no bypass).
 *
 * SAFETY
 * - Refuses to run in production (NODE_ENV=production).
 * - Dry-run performs NO DB writes (connects read-only checks only? no: it does
 *   connect to inspect identity, but performs zero writes). For maximum safety
 *   this script still connects in dry-run to report actual DB state; it never
 *   inserts/updates/deletes in dry-run.
 * - Apply mode requires explicit --apply.
 * - Requires DEMO_MANAGER_PASSWORD env var (min 8 chars) when creating a NEW
 *   demo manager account. Never prints/logs passwords, hashes, DB URIs, secrets.
 * - Never resets/changes an existing demo manager account password.
 * - Never touches Demo Member (demo_member / DEMO-MEMBER-001) or any real record.
 * - Aborts on identity collisions or ambiguous demo identities.
 * - Uses a MongoDB transaction for apply writes when supported; aborts if
 *   transaction support cannot be confirmed before any write.
 *
 * USAGE (manual only; do NOT run automatically):
 *   cd backend
 *   node src/scripts/seedDemoManagerAccount.js --dry-run
 *   DEMO_MANAGER_PASSWORD='...' node src/scripts/seedDemoManagerAccount.js --apply
 */
import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import { hashPassword } from "../utils/password.js";

const DEMO_MANAGER_LOGIN_ID = "demo_manager";
const DEMO_MANAGER_MEMBER_ID = "DEMO-MANAGER-001";
const DEMO_MANAGER_NAME = "Demo Manager";
const DEMO_MANAGER_BLOCK = "A";
const DEMO_MANAGER_ROOM = "M-101";

const DEMO_MEMBER_LOGIN_ID = "demo_member";
const DEMO_MEMBER_MEMBER_ID = "DEMO-MEMBER-001";

const isProduction = () => process.env.NODE_ENV === "production";
const args = new Set(process.argv.slice(2));
const isDryRun = args.has("--dry-run") || args.has("--preview");
const isApply = args.has("--apply");

const usage = () => {
  console.log("Usage:");
  console.log("  node src/scripts/seedDemoManagerAccount.js --dry-run");
  console.log("  DEMO_MANAGER_PASSWORD='...' node src/scripts/seedDemoManagerAccount.js --apply");
};

const getRequiredDemoPasswordForNewAccount = () => {
  const password = process.env.DEMO_MANAGER_PASSWORD;
  if (typeof password !== "string" || password.length < 8) {
    throw new Error(
      "DEMO_MANAGER_PASSWORD environment variable is required (min 8 chars) to create a NEW demo manager account. " +
      "Set it locally for this manual run only. Aborting before any database mutation. " +
      "Existing demo manager account passwords are never changed."
    );
  }
  return password;
};

const assertSafeMode = () => {
  if (isProduction()) {
    throw new Error("Refusing to seed demo manager data in production (NODE_ENV=production).");
  }
  if (isDryRun === isApply) {
    usage();
    throw new Error("Specify exactly one mode: --dry-run or --apply.");
  }
};

const getTransactionSupport = () => {
  const client = mongoose.connection.getClient?.() || mongoose.connection.client;
  const topologyType = client?.topology?.description?.type || "unknown";
  const supported = topologyType === "ReplicaSetWithPrimary" || topologyType === "Sharded" || topologyType === "LoadBalanced";
  return { supported, topologyType };
};

const assertTransactionSupportOrAbort = () => {
  const { supported, topologyType } = getTransactionSupport();
  if (!supported) {
    throw new Error(
      `MongoDB transactions are required but could not be positively confirmed (topology type: ${topologyType}). ` +
      "Aborting before any account/profile mutation. No non-transactional fallback is used."
    );
  }
  return { topologyType };
};

const findWithSession = async (Model, filter, select, session) => {
  let q = Model.find(filter);
  if (select) q = q.select(select);
  if (session) q = q.session(session);
  return q.lean();
};

const assertUserAccountLinksSafe = async ({ userId, expectedAccountId = null, allowMissingDemoManagerAccount = false, session = null }) => {
  const linkedAccounts = await findWithSession(Account, { user: userId }, "_id loginId role isDemo isActive user", session);
  const nonDemo = linkedAccounts.filter((a) => a.isDemo !== true);
  if (nonDemo.length > 0) {
    throw new Error("Unsafe state: selected demo user is linked to a non-demo account. Aborting.");
  }
  const demoManagerAccounts = linkedAccounts.filter((a) => a.isDemo === true && a.role === "manager");
  if (demoManagerAccounts.length === 0) {
    if (!allowMissingDemoManagerAccount) {
      throw new Error("Unsafe/ambiguous state: demo user has no demo manager account and creation is not allowed in this path. Aborting.");
    }
    if (linkedAccounts.length > 0) {
      throw new Error("Ambiguous state: demo user has linked demo accounts but no demo manager account. Aborting.");
    }
    return { linkedAccounts, demoManagerAccount: null };
  }
  if (demoManagerAccounts.length > 1) {
    throw new Error("Ambiguous state: selected user has multiple demo manager accounts. Aborting.");
  }
  const demoManagerAccount = demoManagerAccounts[0];
  if (demoManagerAccount.loginId !== DEMO_MANAGER_LOGIN_ID) {
    throw new Error(`Ambiguous state: demo user linked to demo account '${demoManagerAccount.loginId}', not '${DEMO_MANAGER_LOGIN_ID}'. Aborting.`);
  }
  if (expectedAccountId && String(demoManagerAccount._id) !== String(expectedAccountId)) {
    throw new Error("Ambiguous state: demo user account link does not match expected demo account. Aborting.");
  }
  const extraLinked = linkedAccounts.filter((a) => String(a._id) !== String(demoManagerAccount._id));
  if (extraLinked.length > 0) {
    throw new Error("Ambiguous state: selected demo user has additional linked accounts. Aborting.");
  }
  return { linkedAccounts, demoManagerAccount };
};

const findDemoManagerIdentity = async () => {
  const [accountsByLogin, usersByMemberId, demoMemberAccounts, demoMemberUsers] = await Promise.all([
    Account.find({ loginId: DEMO_MANAGER_LOGIN_ID }).select("_id loginId role isDemo isActive user").lean(),
    User.find({ memberId: DEMO_MANAGER_MEMBER_ID }).select("_id memberId name block room status isDemo").lean(),
    Account.find({ loginId: DEMO_MEMBER_LOGIN_ID }).select("_id loginId role isDemo isActive").lean(),
    User.find({ memberId: DEMO_MEMBER_MEMBER_ID }).select("_id memberId isDemo").lean(),
  ]);

  // Explicitly protect the existing Demo Member identity.
  for (const acc of demoMemberAccounts) {
    if (acc.isDemo !== true) throw new Error(`Collision/safety: '${DEMO_MEMBER_LOGIN_ID}' exists as non-demo account. Aborting.`);
  }
  for (const usr of demoMemberUsers) {
    if (usr.isDemo !== true) throw new Error(`Collision/safety: '${DEMO_MEMBER_MEMBER_ID}' exists as non-demo user. Aborting.`);
  }

  for (const acc of accountsByLogin) {
    if (acc.isDemo !== true) {
      throw new Error(`Collision: loginId '${DEMO_MANAGER_LOGIN_ID}' exists as a non-demo account. Aborting without changes.`);
    }
  }
  for (const usr of usersByMemberId) {
    if (usr.isDemo !== true) {
      throw new Error(`Collision: memberId '${DEMO_MANAGER_MEMBER_ID}' exists as a non-demo user. Aborting without changes.`);
    }
  }
  if (accountsByLogin.length > 1) throw new Error(`Ambiguous state: multiple accounts found for loginId '${DEMO_MANAGER_LOGIN_ID}'. Aborting.`);
  if (usersByMemberId.length > 1) throw new Error(`Ambiguous state: multiple users found for memberId '${DEMO_MANAGER_MEMBER_ID}'. Aborting.`);

  const accountByLogin = accountsByLogin[0] || null;
  const userByMemberId = usersByMemberId[0] || null;

  if (accountByLogin) {
    if (accountByLogin.role !== "manager") {
      throw new Error("Ambiguous/unsafe state: demo_manager login exists but is not a manager account. Aborting.");
    }
    if (!accountByLogin.user) throw new Error("Ambiguous state: demo manager account has no linked user. Aborting.");
    const linkedUser = await User.findById(accountByLogin.user).select("_id memberId name block room status isDemo").lean();
    if (!linkedUser) throw new Error("Ambiguous state: demo manager account links to missing user. Aborting.");
    if (linkedUser.isDemo !== true) throw new Error("Unsafe link: demo manager account is linked to a non-demo user. Aborting.");
    if (accountByLogin.isActive !== true) throw new Error("Unsafe state: existing demo manager account is inactive. Aborting without changing it.");
    if (linkedUser.status !== "active") throw new Error("Unsafe state: existing demo manager user is not active. Aborting without changing it.");
    if (userByMemberId && String(userByMemberId._id) !== String(linkedUser._id)) {
      throw new Error("Ambiguous state: demo manager login account and demo manager memberId refer to different users. Aborting.");
    }
    await assertUserAccountLinksSafe({ userId: linkedUser._id, expectedAccountId: accountByLogin._id, allowMissingDemoManagerAccount: false, session: null });
    return {
      mode: "existing",
      account: accountByLogin,
      user: linkedUser,
      notes: ["Using existing explicit demo manager account/user identity after safety checks."],
    };
  }

  if (userByMemberId) {
    if (userByMemberId.status !== "active") throw new Error("Unsafe state: existing demo manager user is not active. Aborting without changing it.");
    const { demoManagerAccount } = await assertUserAccountLinksSafe({
      userId: userByMemberId._id,
      expectedAccountId: null,
      allowMissingDemoManagerAccount: true,
      session: null,
    });
    if (demoManagerAccount) {
      throw new Error(`Ambiguous state: demo manager user is linked to '${demoManagerAccount.loginId}', not '${DEMO_MANAGER_LOGIN_ID}'. Aborting.`);
    }
    return {
      mode: "create-account",
      account: null,
      user: userByMemberId,
      notes: ["Existing demo manager user found with no linked accounts; demo manager account will be created for that same demo user only."],
    };
  }

  return {
    mode: "create-both",
    account: null,
    user: null,
    notes: ["No explicit demo manager identity found; will create a new isolated demo manager user + demo manager account."],
  };
};

const summarizePlan = ({ identity, topologyType }) => ({
  mode: isDryRun ? "dry-run (no writes)" : "apply (writes enabled)",
  transactionRequirement: {
    required: true,
    supportedTopologyType: topologyType || "not checked before connect",
    note: "Apply requires a transaction-capable MongoDB deployment. No non-transactional fallback.",
  },
  identity: {
    action: identity.mode,
    loginId: DEMO_MANAGER_LOGIN_ID,
    memberId: identity.user?.memberId || DEMO_MANAGER_MEMBER_ID,
    role: "manager",
    isDemo: true,
    existingUserId: identity.user?._id ? String(identity.user._id) : null,
    existingAccountId: identity.account?._id ? String(identity.account._id) : null,
  },
  willCreate: {
    user: identity.mode === "create-both",
    account: identity.mode === "create-both" || identity.mode === "create-account",
  },
  safety: [
    "Demo Member (demo_member / DEMO-MEMBER-001) is never modified.",
    "No real user/account is modified.",
    "No passwords, hashes, DB URIs, or secrets are printed.",
    "Existing demo manager password is never reset/changed.",
    "Demo account/profile are marked isDemo:true.",
  ],
  notes: identity.notes,
});

const createDemoManagerIdentityIfNeeded = async ({ identity, session }) => {
  let user = identity.user;
  let account = identity.account;
  let createdUser = false;
  let createdAccount = false;

  if (!user) {
    const docs = [{
      memberId: DEMO_MANAGER_MEMBER_ID,
      name: DEMO_MANAGER_NAME,
      phone: "",
      parentPhone: "",
      block: DEMO_MANAGER_BLOCK,
      room: DEMO_MANAGER_ROOM,
      monthlyRent: 0,
      joinedAt: new Date("2026-01-01T00:00:00.000Z"),
      status: "active",
      isDemo: true,
      showName: true,
      showPhone: false,
      showBlock: true,
      showRoom: true,
      profileImage: "",
      coverImage: "",
    }];
    const created = await User.create(docs, { session });
    user = created[0].toObject();
    createdUser = true;
  } else if (user.isDemo !== true) {
    throw new Error("Refusing to use non-demo user.");
  }

  if (!account) {
    const demoPassword = getRequiredDemoPasswordForNewAccount();
    const passwordHash = await hashPassword(demoPassword);
    const docs = [{
      loginId: DEMO_MANAGER_LOGIN_ID,
      passwordHash,
      user: user._id,
      role: "manager",
      managedBlocks: [],
      mustChangePassword: false,
      isActive: true,
      isDemo: true,
    }];
    const created = await Account.create(docs, { session });
    account = created[0].toObject();
    createdAccount = true;
  } else {
    if (account.isDemo !== true) throw new Error("Refusing to use non-demo account.");
    if (String(account.user) !== String(user._id)) throw new Error("Refusing to use mismatched account/user.");
    // Existing demo manager account password is intentionally NOT reset/changed.
  }

  await assertUserAccountLinksSafe({
    userId: user._id,
    expectedAccountId: account._id,
    allowMissingDemoManagerAccount: false,
    session,
  });

  return { user, account, createdUser, createdAccount };
};

const applyWithTransaction = async ({ identity, topologyType }) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const resolved = await createDemoManagerIdentityIfNeeded({ identity, session });
      result = {
        strategy: "mongodb-transaction",
        topologyType,
        userId: String(resolved.user._id),
        accountId: String(resolved.account._id),
        createdUser: resolved.createdUser,
        createdAccount: resolved.createdAccount,
        loginId: DEMO_MANAGER_LOGIN_ID,
        memberId: DEMO_MANAGER_MEMBER_ID,
        role: "manager",
        isDemo: true,
      };
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const run = async () => {
  assertSafeMode();
  await connectDB();

  const identity = await findDemoManagerIdentity();
  const needsNewAccount = !identity.account;
  const passwordConfigured = typeof process.env.DEMO_MANAGER_PASSWORD === "string" && process.env.DEMO_MANAGER_PASSWORD.length >= 8;

  if (isDryRun) {
    const plan = summarizePlan({ identity, topologyType: "checked at apply time" });
    plan.password = {
      requiredForApply: needsNewAccount,
      configured: passwordConfigured,
      note: needsNewAccount
        ? "DEMO_MANAGER_PASSWORD (min 8 chars) is required for --apply when creating a NEW demo manager account. It is never printed or stored in plaintext."
        : "Existing demo manager account password will NOT be reset or changed.",
    };
    console.log("Demo manager seed dry-run plan (no DB writes):");
    console.log(JSON.stringify(plan, null, 2));
    await mongoose.disconnect();
    return;
  }

  if (needsNewAccount) {
    // Validate presence/format now; value is never printed and only used inside transaction.
    getRequiredDemoPasswordForNewAccount();
  }

  const { topologyType } = assertTransactionSupportOrAbort();
  const prePlan = summarizePlan({ identity, topologyType });
  console.log("Planned changes (validated, before write):");
  console.log(JSON.stringify(prePlan, null, 2));

  const result = await applyWithTransaction({ identity, topologyType });
  console.log("Demo manager seed apply completed.");
  console.log(JSON.stringify({
    ...result,
    notes: [
      "Only demo manager identity was created/verified.",
      "Demo Member (demo_member / DEMO-MEMBER-001) was not modified.",
      "No real member data was modified.",
      "No passwords, password hashes, DB URIs, or secrets were printed.",
      "Password was set only if a NEW demo manager account was created and was never printed.",
    ],
  }, null, 2));

  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error("Demo manager seed failed safely:", error.message);
  try {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  } catch {
    // ignore disconnect errors during failure handling
  }
  process.exit(1);
});
