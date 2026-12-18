/**
 * Development-only demo dashboard seed script (SAFE / REVIEWED).
 *
 * PURPOSE
 * - Prepare isolated demo data for the Member Dashboard (MealRecord + DepositRecord).
 * - Demo data is for development preview only.
 *
 * SAFETY GUARANTEES (script behavior)
 * - Refuses to run in production (NODE_ENV=production).
 * - Never attaches demo records to a real (non-demo) User/Account.
 * - Detects DEMO-MEMBER-001 / demo_member identity collisions with non-demo records and aborts.
 * - Verifies cross-links: selected demo user must not be linked to any non-demo account and must not have ambiguous demo accounts.
 * - Does not silently reuse ambiguous demo identities.
 * - Dry-run mode performs NO DB connection and writes nothing.
 * - Apply mode requires MongoDB transaction support (replica set, sharded, or LoadBalanced deployment). If transaction support cannot be positively established, it aborts before any write.
 * - No non-transactional fallback exists (unique indexes make insert-then-delete unsafe; delete-then-insert is unsafe without transactions).
 * - User/account creation and demo record replacement happen inside the same MongoDB transaction and use the same session.
 * - Any transaction failure aborts all changes.
 * - For NEW demo account creation, requires DEMO_MEMBER_PASSWORD env var (min 8 chars); aborts before any DB mutation if missing/invalid.
 * - Never prints/logs passwords, password hashes, DB URIs, or secrets. Never stores plaintext passwords.
 * - Existing demo account passwords are never reset/changed.
 *
 * TIMEZONE NOTE
 * - Uses Asia/Dhaka as a centralized PROVISIONAL default (NOT approved/finalized).
 *
 * USAGE (manual only; do NOT run automatically):
 *   cd backend
 *   node src/scripts/seedDemoDashboardData.js --dry-run   # read-only preview, no writes, no DB connection
 *   node src/scripts/seedDemoDashboardData.js --apply     # performs writes (after review) on transaction-capable MongoDB
 */
import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/database.js";
import Account from "../models/Account.js";
import User from "../models/User.js";
import MealRecord from "../models/MealRecord.js";
import DepositRecord from "../models/DepositRecord.js";
import { hashPassword } from "../utils/password.js";
import { getDateKeyInTimeZone, getLastNMonthKeys, getAppTimeZone, getDaysInCalendarMonth } from "../utils/date.js";

const DEMO_LOGIN_ID = "demo_member";
const DEMO_MEMBER_ID = "DEMO-MEMBER-001";
const DEMO_NAME = "Demo Member";
const DEMO_BLOCK = "A";
const DEMO_ROOM = "D-101";
const MEAL_SLOTS = ["breakfast", "lunch", "dinner"];

const isProduction = () => process.env.NODE_ENV === "production";

const args = new Set(process.argv.slice(2));
const isDryRun = args.has("--dry-run") || args.has("--preview");
const isApply = args.has("--apply");

const usage = () => {
  console.log("Usage:");
  console.log("  node src/scripts/seedDemoDashboardData.js --dry-run   # preview intended changes (no writes, no DB connection)");
  console.log("  node src/scripts/seedDemoDashboardData.js --apply     # apply changes (manual, after review)");
};

const getRequiredDemoPasswordForNewAccount = () => {
  const password = process.env.DEMO_MEMBER_PASSWORD;
  if (typeof password !== "string" || password.length < 8) {
    throw new Error(
      "DEMO_MEMBER_PASSWORD environment variable is required (min 8 chars) to create a NEW demo member account. " +
      "Set it in your local environment for this manual run only. " +
      "Aborting before any database mutation. Existing demo account passwords are never changed."
    );
  }
  return password;
};

const assertSafeMode = () => {
  if (isProduction()) {
    throw new Error("Refusing to seed demo dashboard data in production (NODE_ENV=production).");
  }
  if (isDryRun === isApply) {
    usage();
    throw new Error("Specify exactly one mode: --dry-run or --apply.");
  }
};

const isValidDateKey = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

const makeDate = (monthKey, day) => `${monthKey}-${String(day).padStart(2, "0")}`;

const slot = (status, mealCount = 0, riceCount = 0) => {
  if (status !== "verified" && status !== "not_recorded") {
    throw new Error(`Invalid slot status: ${status}`);
  }
  if (!Number.isInteger(mealCount) || mealCount < 0) throw new Error("Invalid mealCount");
  if (!Number.isInteger(riceCount) || riceCount < 0) throw new Error("Invalid riceCount");
  // Keep missing slots distinguishable from verified zero counts by status.
  return { status, mealCount, riceCount };
};

const computeOverallStatus = (slots) => {
  const verifiedCount = MEAL_SLOTS.filter((name) => slots[name].status === "verified").length;
  if (verifiedCount === 0) return "not_recorded";
  if (verifiedCount === MEAL_SLOTS.length) return "verified";
  return "partial";
};

const buildMealRecord = ({ userId, block, date, isDemo, pattern }) => {
  if (!isValidDateKey(date)) throw new Error(`Invalid generated date: ${date}`);
  if (isDemo !== true) throw new Error("Demo record must have isDemo:true");
  if (!["A", "B"].includes(block)) throw new Error("Invalid block");

  let slots;
  switch (pattern) {
    case "full":
      slots = { breakfast: slot("verified", 1, 1), lunch: slot("verified", 2, 1), dinner: slot("verified", 1, 1) };
      break;
    case "full_zero_rice":
      // Verified zero is distinguishable from not_recorded by status.
      slots = { breakfast: slot("verified", 1, 0), lunch: slot("verified", 1, 0), dinner: slot("verified", 1, 0) };
      break;
    case "partial_morning_only":
      slots = { breakfast: slot("verified", 1, 1), lunch: slot("not_recorded", 0, 0), dinner: slot("not_recorded", 0, 0) };
      break;
    case "partial_no_dinner":
      slots = { breakfast: slot("verified", 1, 1), lunch: slot("verified", 2, 1), dinner: slot("not_recorded", 0, 0) };
      break;
    case "partial_dinner_only":
      slots = { breakfast: slot("not_recorded", 0, 0), lunch: slot("not_recorded", 0, 0), dinner: slot("verified", 1, 1) };
      break;
    case "all_not_recorded":
      // Intentionally missing demo day: record exists but no slot is verified.
      slots = { breakfast: slot("not_recorded", 0, 0), lunch: slot("not_recorded", 0, 0), dinner: slot("not_recorded", 0, 0) };
      break;
    default:
      throw new Error(`Unknown meal pattern: ${pattern}`);
  }

  return {
    user: userId,
    date,
    block,
    breakfast: slots.breakfast,
    lunch: slots.lunch,
    dinner: slots.dinner,
    status: computeOverallStatus(slots),
    isDemo: true,
  };
};

const buildDepositRecord = ({ userId, date, amount, isDemo }) => {
  if (!isValidDateKey(date)) throw new Error(`Invalid deposit date: ${date}`);
  if (isDemo !== true) throw new Error("Demo deposit must have isDemo:true");
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    throw new Error("Invalid deposit amount");
  }
  return { user: userId, amount, date, isDemo: true };
};

const generateDemoData = ({ userId, block }) => {
  const timeZone = getAppTimeZone(); // PROVISIONAL default (Asia/Dhaka), not approved.
  const monthKeys = getLastNMonthKeys(6, new Date(), timeZone);
  const todayKey = getDateKeyInTimeZone(new Date(), timeZone);
  const currentMonth = todayKey.slice(0, 7);
  const todayDay = Number(todayKey.slice(8, 10));

  const mealDocs = [];
  const depositDocs = [];

  monthKeys.forEach((monthKey, index) => {
    const daysInMonth = getDaysInCalendarMonth(monthKey);
    // Previous completed months: full calendar month. Current month: day 1 through today's BD date only.
    const lastDayToGenerate = monthKey === currentMonth ? Math.min(todayDay, daysInMonth) : daysInMonth;

    for (let day = 1; day <= lastDayToGenerate; day += 1) {
      // Deterministic patterns. Every calendar day gets exactly one MealRecord.
      // Every 7th day is intentionally missing: record exists with all slots not_recorded + zero counts.
      let pattern = "full";
      if (day % 7 === 0) pattern = "all_not_recorded";
      else if (day % 11 === 0) pattern = "partial_morning_only";
      else if (day % 9 === 0) pattern = "partial_no_dinner";
      else if (day % 13 === 0) pattern = "partial_dinner_only";
      else if (day % 5 === 0) pattern = "full_zero_rice";

      mealDocs.push(buildMealRecord({ userId, block, date: makeDate(monthKey, day), isDemo: true, pattern }));
    }

    const base = 1500 + index * 150;
    const plannedDeposits = [{ day: 3, amount: base }];

    if (index % 2 === 0) {
      plannedDeposits.push({ day: 15, amount: 800 });
    }

    for (const planned of plannedDeposits) {
      const depositDate = makeDate(monthKey, planned.day);
      // Never generate a deposit dated after today in the provisional app timezone.
      if (depositDate <= todayKey) {
        depositDocs.push(buildDepositRecord({
          userId,
          date: depositDate,
          amount: planned.amount,
          isDemo: true,
        }));
      }
    }
  });

  return { monthKeys, todayKey, timeZone, mealDocs, depositDocs };
};

const validateGeneratedData = ({ mealDocs, depositDocs, userId, todayKey }) => {
  const errors = [];
  const seenMealDates = new Set();

  if (!isValidDateKey(todayKey)) {
    errors.push("Invalid todayKey supplied to generated-data validation");
  }

  for (const doc of mealDocs) {
    if (String(doc.user) !== String(userId)) errors.push("Meal doc has unexpected user");
    if (doc.isDemo !== true) errors.push("Meal doc missing isDemo:true");
    if (!isValidDateKey(doc.date)) errors.push(`Invalid meal date: ${doc.date}`);
    if (!["A", "B"].includes(doc.block)) errors.push(`Invalid meal block: ${doc.block}`);
    if (!["verified", "partial", "not_recorded"].includes(doc.status)) errors.push(`Invalid meal status: ${doc.status}`);
    const key = `${doc.user}:${doc.date}:${doc.isDemo}`;
    if (seenMealDates.has(key)) errors.push(`Duplicate meal record key: ${doc.date}`);
    seenMealDates.add(key);

    let verifiedCount = 0;
    for (const slotName of MEAL_SLOTS) {
      const s = doc[slotName];
      if (!s || typeof s !== "object") {
        errors.push(`Missing or invalid ${slotName} slot for ${doc.date}`);
        continue;
      }
      if (!["verified", "not_recorded"].includes(s.status)) errors.push(`Invalid ${slotName} status for ${doc.date}`);
      if (!Number.isInteger(s.mealCount) || s.mealCount < 0) errors.push(`Invalid ${slotName} mealCount for ${doc.date}`);
      if (!Number.isInteger(s.riceCount) || s.riceCount < 0) errors.push(`Invalid ${slotName} riceCount for ${doc.date}`);
      if (s.status === "not_recorded" && (s.mealCount !== 0 || s.riceCount !== 0)) {
        errors.push(`not_recorded ${slotName} must keep zero counts for ${doc.date}`);
      }
      if (s.status === "verified") verifiedCount += 1;
    }
    const expectedStatus = verifiedCount === 0 ? "not_recorded" : verifiedCount === 3 ? "verified" : "partial";
    if (doc.status !== expectedStatus) errors.push(`Status mismatch for ${doc.date}: ${doc.status} != ${expectedStatus}`);
  }

  const seenDepositKeys = new Set();
  for (const doc of depositDocs) {
    if (String(doc.user) !== String(userId)) errors.push("Deposit doc has unexpected user");
    if (doc.isDemo !== true) errors.push("Deposit doc missing isDemo:true");
    if (!isValidDateKey(doc.date)) errors.push(`Invalid deposit date: ${doc.date}`);
    if (isValidDateKey(doc.date) && isValidDateKey(todayKey) && doc.date > todayKey) {
      errors.push(`Future deposit date is not allowed: ${doc.date} > ${todayKey}`);
    }
    if (typeof doc.amount !== "number" || !Number.isFinite(doc.amount) || doc.amount < 0) errors.push(`Invalid deposit amount: ${doc.date}`);
    const key = `${doc.user}:${doc.date}:${doc.amount}:${doc.isDemo}`;
    if (seenDepositKeys.has(key)) errors.push(`Duplicate deposit record: ${doc.date} ${doc.amount}`);
    seenDepositKeys.add(key);
  }

  return errors;
};

const verifyModelExpectations = () => {
  const issues = [];
  const mealIndexes = MealRecord.schema.indexes();
  const hasMealUnique = mealIndexes.some(([fields, opts]) => fields.user === 1 && fields.date === 1 && fields.isDemo === 1 && opts?.unique);
  if (!hasMealUnique) issues.push("MealRecord missing unique {user,date,isDemo} index");

  for (const slotName of MEAL_SLOTS) {
    for (const fieldName of ["status", "mealCount", "riceCount"]) {
      if (!MealRecord.schema.path(`${slotName}.${fieldName}`)) {
        issues.push(`MealRecord missing schema path: ${slotName}.${fieldName}`);
      }
    }
  }

  const depositIndexes = DepositRecord.schema.indexes();
  const hasDepositUserDate = depositIndexes.some(([fields]) => fields.user === 1 && fields.date === 1 && fields.isDemo === 1);
  if (!hasDepositUserDate) issues.push("DepositRecord missing {user,date,isDemo} index");

  return issues;
};

const verifyActualMealRecordUniqueIndex = async () => {
  let indexes;

  try {
    // Read-only inspection. This function never creates or modifies indexes.
    indexes = await MealRecord.collection.indexes();
  } catch (error) {
    throw new Error(
      `Could not inspect actual MealRecord collection indexes: ${error.message}. ` +
      "Aborting before any account or record mutation."
    );
  }

  const hasActualUniqueIndex = indexes.some((index) => {
    const key = index.key || {};
    return (
      index.unique === true &&
      Object.keys(key).length === 3 &&
      key.user === 1 &&
      key.date === 1 &&
      key.isDemo === 1
    );
  });

  if (!hasActualUniqueIndex) {
    throw new Error(
      "Actual MongoDB MealRecord collection is missing the unique {user:1,date:1,isDemo:1} index. " +
      "No index will be created automatically. Aborting before any mutation."
    );
  }
};

const getTransactionSupport = () => {
  // Uses MongoDB driver topology information (no guessing). Transactions require a replica set or sharded cluster.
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
      "This script requires a transaction-capable replica set, sharded, or LoadBalanced MongoDB deployment. " +
      "Aborting before creating/changing any accounts or records. No non-transactional fallback is used because " +
      "MealRecord has a unique {user,date,isDemo} index and partial replacement is unsafe."
    );
  }
  return { topologyType };
};

const findByIdWithSession = async (Model, id, select, session) => {
  let q = Model.findById(id);
  if (select) q = q.select(select);
  if (session) q = q.session(session);
  return q.lean();
};

const findWithSession = async (Model, filter, select, session) => {
  let q = Model.find(filter);
  if (select) q = q.select(select);
  if (session) q = q.session(session);
  return q.lean();
};

const assertUserAccountLinksSafe = async ({ userId, expectedAccountId = null, allowMissingDemoMemberAccount = false, session = null }) => {
  const linkedAccounts = await findWithSession(Account, { user: userId }, "_id loginId role isDemo isActive user", session);

  const nonDemo = linkedAccounts.filter((a) => a.isDemo !== true);
  if (nonDemo.length > 0) {
    throw new Error("Unsafe state: selected demo user is linked to a non-demo account. Aborting.");
  }

  const demoMemberAccounts = linkedAccounts.filter((a) => a.isDemo === true && a.role === "member");
  if (demoMemberAccounts.length === 0) {
    if (!allowMissingDemoMemberAccount) {
      throw new Error("Unsafe/ambiguous state: demo user has no demo member account and creation is not allowed in this path. Aborting.");
    }
    if (linkedAccounts.length > 0) {
      throw new Error("Ambiguous state: demo user has linked demo accounts but no demo member account. Aborting.");
    }
    return { linkedAccounts, demoMemberAccount: null };
  }

  if (demoMemberAccounts.length > 1) {
    throw new Error("Ambiguous state: selected user has multiple demo member accounts. Aborting.");
  }

  const demoMemberAccount = demoMemberAccounts[0];
  if (demoMemberAccount.loginId !== DEMO_LOGIN_ID) {
    throw new Error(`Ambiguous state: demo user linked to demo account '${demoMemberAccount.loginId}', not '${DEMO_LOGIN_ID}'. Aborting.`);
  }
  if (expectedAccountId && String(demoMemberAccount._id) !== String(expectedAccountId)) {
    throw new Error("Ambiguous state: demo user account link does not match expected demo account. Aborting.");
  }

  const extraLinked = linkedAccounts.filter((a) => String(a._id) !== String(demoMemberAccount._id));
  if (extraLinked.length > 0) {
    throw new Error("Ambiguous state: selected demo user has additional linked accounts. Aborting.");
  }

  return { linkedAccounts, demoMemberAccount };
};

const findDemoIdentity = async () => {
  const [accountsByLogin, usersByMemberId, demoMemberAccounts] = await Promise.all([
    Account.find({ loginId: DEMO_LOGIN_ID }).select("_id loginId role isDemo isActive user").lean(),
    User.find({ memberId: DEMO_MEMBER_ID }).select("_id memberId name block room status isDemo").lean(),
    Account.find({ isDemo: true, role: "member" }).select("_id loginId role isDemo isActive user").populate("user", "memberId name block room status isDemo").lean(),
  ]);

  // Collision detection: known demo identifiers must never point to real records.
  for (const acc of accountsByLogin) {
    if (acc.isDemo !== true) {
      throw new Error(`Collision: loginId '${DEMO_LOGIN_ID}' exists as a non-demo account. Aborting without changes.`);
    }
  }
  for (const usr of usersByMemberId) {
    if (usr.isDemo !== true) {
      throw new Error(`Collision: memberId '${DEMO_MEMBER_ID}' exists as a non-demo user. Aborting without changes.`);
    }
  }

  if (accountsByLogin.length > 1) {
    throw new Error(`Ambiguous state: multiple accounts found for loginId '${DEMO_LOGIN_ID}'. Aborting.`);
  }
  if (usersByMemberId.length > 1) {
    throw new Error(`Ambiguous state: multiple users found for memberId '${DEMO_MEMBER_ID}'. Aborting.`);
  }

  const accountByLogin = accountsByLogin[0] || null;
  const userByMemberId = usersByMemberId[0] || null;

  // If a demo account exists for login, it must be safely linked to a demo user.
  if (accountByLogin) {
    if (!accountByLogin.user) throw new Error("Ambiguous state: demo login account has no linked user. Aborting.");
    const linkedUser = await User.findById(accountByLogin.user).select("_id memberId name block room status isDemo").lean();
    if (!linkedUser) throw new Error("Ambiguous state: demo login account links to missing user. Aborting.");
    if (linkedUser.isDemo !== true) throw new Error("Unsafe link: demo account is linked to a non-demo user. Aborting.");
    if (accountByLogin.isActive !== true) throw new Error("Unsafe state: existing demo account is inactive. Aborting without changing it.");
    if (linkedUser.status !== "active") throw new Error("Unsafe state: existing demo user is not active. Aborting without changing it.");
    if (accountByLogin.role !== "member") throw new Error("Ambiguous state: demo login account is not a member account. Aborting.");

    // If the known demo memberId exists, it must be the same user.
    if (userByMemberId && String(userByMemberId._id) !== String(linkedUser._id)) {
      throw new Error("Ambiguous state: demo login account and demo memberId refer to different users. Aborting.");
    }

    // Cross-link validation: inspect all accounts linked to selected user.
    await assertUserAccountLinksSafe({ userId: linkedUser._id, expectedAccountId: accountByLogin._id, allowMissingDemoMemberAccount: false, session: null });

    // Ensure no other active demo member identities create ambiguity beyond explicit ID.
    const activeDemoMemberAccounts = demoMemberAccounts.filter((a) => a.isActive === true && a.user && a.user.isDemo === true);
    const otherExplicitMismatches = activeDemoMemberAccounts.filter((a) => String(a._id) !== String(accountByLogin._id) && (a.loginId === DEMO_LOGIN_ID || a.user?.memberId === DEMO_MEMBER_ID));
    if (otherExplicitMismatches.length > 0) {
      throw new Error("Ambiguous state: multiple demo identities match explicit demo identifiers. Aborting.");
    }

    return {
      mode: "existing",
      account: accountByLogin,
      user: linkedUser,
      notes: ["Using existing explicit demo account/user identity after collision and cross-link safety checks."],
    };
  }

  // No explicit demo login account. We may use existing demo memberId user only if safe.
  if (userByMemberId) {
    if (userByMemberId.isDemo !== true) throw new Error("Collision: memberId belongs to non-demo user. Aborting.");
    if (userByMemberId.status !== "active") {
      throw new Error("Unsafe state: existing demo user is not active. Aborting without changing it.");
    }

    // Cross-link validation on all accounts linked to this demo user.
    const { demoMemberAccount } = await assertUserAccountLinksSafe({
      userId: userByMemberId._id,
      expectedAccountId: null,
      allowMissingDemoMemberAccount: true,
      session: null,
    });

    if (demoMemberAccount) {
      // Explicit identity required; don't silently reuse a different demo login.
      throw new Error(`Ambiguous state: demo user is linked to demo account '${demoMemberAccount.loginId}', not '${DEMO_LOGIN_ID}'. Aborting.`);
    }

    // No linked demo member account exists. Safe to create only the explicit demo account for this demo user.
    return {
      mode: "create-account",
      account: null,
      user: userByMemberId,
      notes: ["Existing demo user found with no linked accounts; demo member account will be created only for that same demo user."],
    };
  }

  // No explicit demo identity found. Avoid ambiguous reuse of other demo members.
  const activeDemoMemberAccounts = demoMemberAccounts.filter((a) => a.isActive === true && a.user && a.user.isDemo === true);
  if (activeDemoMemberAccounts.length > 0) {
    const ids = activeDemoMemberAccounts.map((a) => ({ loginId: a.loginId, memberId: a.user.memberId }));
    throw new Error(
      `Ambiguous state: demo member account(s) exist but none match explicit '${DEMO_LOGIN_ID}/${DEMO_MEMBER_ID}'. ` +
      `Refusing to silently reuse another demo identity. Found: ${JSON.stringify(ids)}`
    );
  }

  return {
    mode: "create-both",
    account: null,
    user: null,
    notes: ["No explicit demo identity found; will create a new isolated demo user + demo member account."],
  };
};

const summarizePlan = ({ identity, mealDocs, depositDocs, existingMealCount, existingDepositCount, monthKeys, todayKey, timeZone, topologyType }) => {
  return {
    mode: isDryRun ? "dry-run (no writes, no DB connection)" : "apply (writes enabled)",
    transactionRequirement: {
      required: true,
      supportedTopologyType: topologyType || "not checked in dry-run",
      note: "Apply requires a replica set or sharded MongoDB deployment with transaction support. No non-transactional fallback.",
    },
    timezone: {
      value: timeZone,
      status: "PROVISIONAL - NOT APPROVED",
    },
    identity: {
      action: identity.mode,
      loginId: DEMO_LOGIN_ID,
      memberId: identity.user?.memberId || DEMO_MEMBER_ID,
      userIsDemo: identity.user?.isDemo ?? true,
      accountIsDemo: identity.account?.isDemo ?? true,
      existingUserId: identity.user?._id ? String(identity.user._id) : null,
      existingAccountId: identity.account?._id ? String(identity.account._id) : null,
    },
    replacement: {
      target: "demo-only MealRecord/DepositRecord for selected demo user",
      willDelete: { mealRecords: existingMealCount, depositRecords: existingDepositCount },
      willInsert: { mealRecords: mealDocs.length, depositRecords: depositDocs.length },
      months: monthKeys,
      todayKey,
    },
    mealRecordBreakdown: mealDocs.reduce((acc, d) => { acc[d.status] = (acc[d.status] || 0) + 1; return acc; }, {}),
    depositTotalAmount: depositDocs.reduce((sum, d) => sum + d.amount, 0),
    notes: [
      ...identity.notes,
      "Only isDemo:true records will be written/deleted.",
      "No real member/user/account records will be modified.",
      "Missing slots/days remain distinguishable as not_recorded; verified zero counts remain verified.",
      "No passwords, password hashes, DB URIs, or secrets are printed.",
    ],
  };
};

const createDemoIdentityIfNeeded = async ({ identity, session }) => {
  let user = identity.user;
  let account = identity.account;
  let createdUser = false;
  let createdAccount = false;

  if (!user) {
    const docs = [{
      memberId: DEMO_MEMBER_ID,
      name: DEMO_NAME,
      phone: "",
      parentPhone: "",
      block: DEMO_BLOCK,
      room: DEMO_ROOM,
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
  } else {
    if (user.isDemo !== true) throw new Error("Refusing to use non-demo user.");
  }

  if (!account) {
    // New demo account only: require env-provided password; never print/log it; never store plaintext.
    // mustChangePassword is false for this development-only demo account so the known local demo password
    // can be used for normal login flow during UI testing; production demo login is separately blocked by API.
    const demoPassword = getRequiredDemoPasswordForNewAccount();
    const passwordHash = await hashPassword(demoPassword);
    const docs = [{
      loginId: DEMO_LOGIN_ID,
      passwordHash,
      user: user._id,
      role: "member",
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
    // Existing demo account: password is intentionally NOT reset/changed.
  }

  // Cross-link check after creation/selection inside same session.
  await assertUserAccountLinksSafe({ userId: user._id, expectedAccountId: account._id, allowMissingDemoMemberAccount: false, session });

  return { user, account, createdUser, createdAccount };
};

const validateDocumentsAgainstModelSchema = (Model, documents, label) => {
  const errors = [];

  documents.forEach((document, index) => {
    const validationError = new Model(document).validateSync();

    if (validationError) {
      const messages = Object.values(validationError.errors).map((item) => item.message);
      errors.push(`${label}[${index}]: ${messages.join(", ")}`);
    }
  });

  return errors;
};

const buildValidatedDemoRecordsForUser = ({ userId, block }) => {
  const generated = generateDemoData({ userId, block });
  const errors = validateGeneratedData({
    mealDocs: generated.mealDocs,
    depositDocs: generated.depositDocs,
    userId,
    todayKey: generated.todayKey,
  });

  errors.push(
    ...validateDocumentsAgainstModelSchema(MealRecord, generated.mealDocs, "MealRecord"),
    ...validateDocumentsAgainstModelSchema(DepositRecord, generated.depositDocs, "DepositRecord")
  );

  if (errors.length > 0) {
    throw new Error(`Generated data validation failed: ${errors.join("; ")}`);
  }
  // Safety: ensure no placeholder/mismatched IDs can slip through.
  for (const doc of generated.mealDocs) {
    if (String(doc.user) !== String(userId)) throw new Error("Safety check failed: meal record user mismatch.");
    if (doc.isDemo !== true) throw new Error("Safety check failed: meal record isDemo mismatch.");
  }
  for (const doc of generated.depositDocs) {
    if (String(doc.user) !== String(userId)) throw new Error("Safety check failed: deposit record user mismatch.");
    if (doc.isDemo !== true) throw new Error("Safety check failed: deposit record isDemo mismatch.");
  }
  return generated;
};

const applyWithTransaction = async ({ identity, topologyType }) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const resolved = await createDemoIdentityIfNeeded({ identity, session });

      // Re-read identity docs inside same transaction/session.
      const user = await findByIdWithSession(User, resolved.user._id, "_id memberId name block room status isDemo", session);
      const account = await findByIdWithSession(Account, resolved.account._id, "_id loginId role isDemo isActive user", session);
      if (!user || user.isDemo !== true) throw new Error("Safety check failed: target user is missing or not demo.");
      if (user.status !== "active") throw new Error("Safety check failed: target demo user is not active.");
      if (!account || account.isDemo !== true) throw new Error("Safety check failed: target account is missing or not demo.");
      if (account.isActive !== true) throw new Error("Safety check failed: target demo account is inactive.");
      if (account.role !== "member") throw new Error("Safety check failed: target account is not a member account.");
      if (String(account.user) !== String(user._id)) throw new Error("Safety check failed: account/user mismatch.");
      if (account.loginId !== DEMO_LOGIN_ID) throw new Error("Safety check failed: unexpected demo loginId.");
      if (user.memberId !== DEMO_MEMBER_ID) throw new Error("Safety check failed: unexpected demo memberId.");

      // Cross-link validation inside transaction/session before any data replacement.
      await assertUserAccountLinksSafe({ userId: user._id, expectedAccountId: account._id, allowMissingDemoMemberAccount: false, session });

      // Generate records bound to the actual resolved User _id inside the transaction.
      // Validation happens before deletion; no placeholder IDs are ever inserted.
      const generated = buildValidatedDemoRecordsForUser({ userId: user._id, block: user.block || DEMO_BLOCK });

      const existingMeals = await findWithSession(MealRecord, { user: user._id, isDemo: true }, "_id date", session);
      const existingDeposits = await findWithSession(DepositRecord, { user: user._id, isDemo: true }, "_id date amount", session);

      const delMeals = await MealRecord.deleteMany({ user: user._id, isDemo: true }, { session });
      const delDeposits = await DepositRecord.deleteMany({ user: user._id, isDemo: true }, { session });

      const insertedMeals = generated.mealDocs.length > 0
        ? await MealRecord.insertMany(generated.mealDocs, { session, ordered: true })
        : [];
      const insertedDeposits = generated.depositDocs.length > 0
        ? await DepositRecord.insertMany(generated.depositDocs, { session, ordered: true })
        : [];

      result = {
        strategy: "mongodb-transaction",
        topologyType,
        userId: String(user._id),
        accountId: String(account._id),
        createdUser: resolved.createdUser,
        createdAccount: resolved.createdAccount,
        deleted: { mealRecords: delMeals.deletedCount || 0, depositRecords: delDeposits.deletedCount || 0 },
        deletedIds: {
          mealRecordIds: existingMeals.map((d) => String(d._id)),
          depositRecordIds: existingDeposits.map((d) => String(d._id)),
        },
        inserted: {
          mealRecords: insertedMeals.length,
          depositRecords: insertedDeposits.length,
        },
        insertedIds: {
          mealRecordIds: insertedMeals.map((doc) => String(doc._id)),
          depositRecordIds: insertedDeposits.map((doc) => String(doc._id)),
        },
        monthKeys: generated.monthKeys,
        todayKey: generated.todayKey,
        timeZone: generated.timeZone,
      };
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const run = async () => {
  assertSafeMode();

  const timeZone = getAppTimeZone(); // PROVISIONAL default (Asia/Dhaka), not approved.
  const modelIssues = verifyModelExpectations();
  if (modelIssues.length > 0) {
    throw new Error(`Model/index validation failed: ${modelIssues.join("; ")}`);
  }

  // Generate plan data deterministically (no DB). Use a placeholder ObjectId for validation only.
  const placeholderUserId = new mongoose.Types.ObjectId();
  const { monthKeys, todayKey, mealDocs, depositDocs } = generateDemoData({
    userId: placeholderUserId,
    block: DEMO_BLOCK,
  });

  const dataErrors = validateGeneratedData({
    mealDocs,
    depositDocs,
    userId: placeholderUserId,
    todayKey,
  });
  if (dataErrors.length > 0) {
    throw new Error(`Generated data validation failed: ${dataErrors.join("; ")}`);
  }

  if (isDryRun) {
    // NO DB CONNECTION / NO WRITES.
    const plan = {
      mode: "dry-run (no writes, no DB connection)",
      transactionRequirement: {
        required: true,
        topologyCheck: "not performed in dry-run (no DB connection)",
        note: "Apply will abort unless MongoDB topology positively indicates replica set, sharded, or LoadBalanced transaction support.",
      },
      timezone: { value: timeZone, status: "PROVISIONAL - NOT APPROVED" },
      identityRules: {
        explicitDemoLoginId: DEMO_LOGIN_ID,
        explicitDemoMemberId: DEMO_MEMBER_ID,
        checks: [
          "Abort if demo_member loginId exists on a non-demo account",
          "Abort if DEMO-MEMBER-001 memberId exists on a non-demo user",
          "Abort if demo account links to non-demo user or vice versa",
          "Inspect all accounts linked to selected user; abort on any non-demo or ambiguous demo linkage",
          "Abort on ambiguous duplicate demo identities",
          "Never silently reuse a different demo identity",
        ],
      },
      plannedCreationIfMissing: {
        user: { memberId: DEMO_MEMBER_ID, isDemo: true, status: "active", block: DEMO_BLOCK, room: DEMO_ROOM },
        account: { loginId: DEMO_LOGIN_ID, isDemo: true, role: "member", isActive: true, linkedToDemoUser: true, mustChangePassword: false },
        passwordHandling: "NEW demo account creation requires DEMO_MEMBER_PASSWORD env var (min 8 chars); password is never printed/stored in plaintext; existing demo account passwords are never reset/changed.",
        secretsPrinted: false,
      },
      plannedReplacement: {
        target: "MealRecord/DepositRecord where user=<selected demo user> AND isDemo=true",
        deleteCount: "unknown (dry-run does not connect to DB)",
        insertCounts: { mealRecords: mealDocs.length, depositRecords: depositDocs.length },
        months: monthKeys,
        todayKey,
        coverage: "Every calendar day gets exactly one MealRecord. Previous months: full month. Current month: day 1 through today's Asia/Dhaka date only. No future dates.",
        atomicity: "MongoDB transaction required in apply mode; no non-transactional fallback.",
      },
      mealRecordBreakdown: mealDocs.reduce((acc, d) => { acc[d.status] = (acc[d.status] || 0) + 1; return acc; }, {}),
      depositTotalAmount: depositDocs.reduce((sum, d) => sum + d.amount, 0),
      sampleMealRecords: mealDocs.filter((d) => d.status === "partial").slice(0, 2).map((d) => ({
        date: d.date, status: d.status, block: d.block, isDemo: d.isDemo,
        breakfast: d.breakfast, lunch: d.lunch, dinner: d.dinner,
      })),
      notes: [
        "DRY RUN ONLY: no database connection, no writes, no account/record creation/deletion.",
        "Apply mode will connect and perform identity collision/cross-link checks before any write.",
        "Apply mode requires positively confirmed MongoDB transaction support (replica set, sharded, or LoadBalanced). Otherwise it aborts before any write.",
        "No delete-then-insert and no insert-then-delete fallback (unique MealRecord index makes unsafe replacement possible).",
        "If apply needs to create a NEW demo account and DEMO_MEMBER_PASSWORD is missing/invalid, it aborts before any DB mutation.",
        "Existing demo account passwords are never reset/changed.",
        "Only isDemo:true records are targeted.",
        "Timezone is provisional (Asia/Dhaka), not approved. Previous months include every calendar date; current month stops at today's Bangladesh date.",
      ],
    };
    console.log("Demo seed dry-run plan (no DB changes):");
    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  // APPLY MODE (manual). Connects to DB and writes only after safety checks.
  await connectDB();

  // Read-only database index verification before identity resolution or any possible write.
  await verifyActualMealRecordUniqueIndex();

  // CRITICAL: if a new demo account would be needed, require password env before any DB mutation.
  // We perform identity resolution first (read-only), then abort early if creation would be needed and env is missing.
  const identity = await findDemoIdentity();
  if (!identity.account) {
    // Validate presence/format now; value is never printed and is only used inside transaction if creation is needed.
    getRequiredDemoPasswordForNewAccount();
  }

  // CRITICAL: transaction support must be positively established before any write.
  const { topologyType } = assertTransactionSupportOrAbort();

  // Report intended changes before write (counts of existing demo records to be replaced).
  // For create-both, no existing demo user exists yet; counts are 0 and record user IDs are resolved
  // inside the transaction after the real user is created. No placeholder ID is ever inserted.
  const existingMealCount = identity.user?._id ? await MealRecord.countDocuments({ user: identity.user._id, isDemo: true }) : 0;
  const existingDepositCount = identity.user?._id ? await DepositRecord.countDocuments({ user: identity.user._id, isDemo: true }) : 0;
  const previewUserId = identity.user?._id || new mongoose.Types.ObjectId("000000000000000000000000");
  const previewGenerated = buildValidatedDemoRecordsForUser({
    userId: previewUserId,
    block: identity.user?.block || DEMO_BLOCK,
  });

  const prePlan = summarizePlan({
    identity,
    mealDocs: previewGenerated.mealDocs,
    depositDocs: previewGenerated.depositDocs,
    existingMealCount,
    existingDepositCount,
    monthKeys: previewGenerated.monthKeys,
    todayKey: previewGenerated.todayKey,
    timeZone: previewGenerated.timeZone,
    topologyType,
  });
  console.log("Planned changes (validated, before write):");
  console.log(JSON.stringify(prePlan, null, 2));

  const result = await applyWithTransaction({
    identity,
    topologyType,
  });

  console.log("Demo dashboard seed apply completed.");
  console.log(JSON.stringify({
    ...result,
    monthsSeeded: result.monthKeys,
    todayKey: result.todayKey,
    timezone: { value: result.timeZone, status: "PROVISIONAL - NOT APPROVED" },
    notes: [
      "Only demo (isDemo:true) records were targeted for the selected demo user.",
      "No real member data was modified.",
      "No passwords, password hashes, DB URIs, or secrets were printed.",
      "All creation/replacement writes used a single MongoDB transaction.",
      "Timezone is provisional (Asia/Dhaka), not approved.",
    ],
  }, null, 2));

  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error("Demo seed failed safely:", error.message);
  try {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  } catch {
    // ignore disconnect errors during failure handling
  }
  process.exit(1);
});
