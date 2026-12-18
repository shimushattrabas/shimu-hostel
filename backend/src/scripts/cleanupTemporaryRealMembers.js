/**
 * SAFE CLEANUP FOR THE TWO TEMPORARY REAL MEMBERS
 *
 * Default: DRY RUN (read-only). Nothing is deleted.
 * Apply:   node src/scripts/cleanupTemporaryRealMembers.js --apply
 *
 * Targets are exact pairs only:
 *   User SH-1001 / Account muhammad
 *   User SH-1002 / Account imam
 *
 * Safety rules:
 * - No transaction/session dependency.
 * - No broad collection deletion.
 * - Deletes only identity-verified target Users/Accounts.
 * - Deletes related records only when both the record and its owning target user/account
 *   are positively identified. Ambiguous records are reported as conflicts and skipped.
 * - Demo records are never deleted.
 * - No credentials or connection strings are printed.
 */
import "dotenv/config";
import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import MealRecord from "../models/MealRecord.js";
import MealRecordAudit from "../models/MealRecordAudit.js";
import DepositRecord from "../models/DepositRecord.js";
import AdminAction from "../models/AdminAction.js";

const TARGETS = [
  {
    memberId: "SH-1001",
    loginId: "muhammad",
    name: "Muhammad Yeasin Arafat",
    role: "member",
    status: "active",
    managedBlocks: [],
    block: "A",
    room: "101",
  },
  {
    memberId: "SH-1002",
    loginId: "imam",
    name: "Immam Mottaki Onu",
    role: "manager",
    status: "active",
    managedBlocks: ["A", "B"],
    block: "A",
    room: "102",
  },
];

const APPLY = process.argv.includes("--apply");
const id = (doc) => String(doc?._id);
const sameBlocks = (a, b) =>
  JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());

const userSummary = (user) => ({
  id: id(user),
  memberId: user.memberId,
  name: user.name,
  block: user.block,
  room: user.room,
  status: user.status,
  isDemo: user.isDemo,
  joinedAt: user.joinedAt ? new Date(user.joinedAt).toISOString() : null,
});

const accountSummary = (account) => ({
  id: id(account),
  loginId: account.loginId,
  role: account.role,
  managedBlocks: account.managedBlocks || [],
  isActive: account.isActive,
  isDemo: account.isDemo,
  mustChangePassword: account.mustChangePassword,
  userId: String(account.user),
});

const mealSummary = (record, userMap) => ({
  id: id(record),
  userId: String(record.user),
  memberId: userMap.get(String(record.user))?.memberId || null,
  date: record.date,
  block: record.block,
  status: record.status,
  isDemo: record.isDemo,
});

const depositSummary = (record, userMap) => ({
  id: id(record),
  userId: String(record.user),
  memberId: userMap.get(String(record.user))?.memberId || null,
  amount: record.amount,
  date: record.date,
  isDemo: record.isDemo,
});

const auditSummary = (record) => ({
  id: id(record),
  mealRecordId: String(record.mealRecord),
  actorAccountId: String(record.actorAccount),
  action: record.action,
  date: record.date,
  block: record.block,
  isDemo: record.isDemo,
});

const actionSummary = (record) => ({
  id: id(record),
  actionType: record.actionType,
  actor: String(record.actor),
  target: String(record.target),
  roleBeforeChange: record.roleBeforeChange,
  roleAfterChange: record.roleAfterChange,
  status: record.status,
});

const verifyTargets = async () => {
  const memberIds = TARGETS.map((target) => target.memberId);
  const loginIds = TARGETS.map((target) => target.loginId);

  const [users, accounts] = await Promise.all([
    User.find({ memberId: { $in: memberIds } }).lean(),
    Account.find({ loginId: { $in: loginIds } }).lean(),
  ]);

  const conflicts = [];
  const resolved = [];

  for (const target of TARGETS) {
    const matchingUsers = users.filter((user) => user.memberId === target.memberId);
    const matchingAccounts = accounts.filter((account) => account.loginId === target.loginId);

    if (matchingUsers.length !== 1) {
      conflicts.push(
        `Expected exactly 1 User for memberId '${target.memberId}', found ${matchingUsers.length}.`
      );
    }
    if (matchingAccounts.length !== 1) {
      conflicts.push(
        `Expected exactly 1 Account for loginId '${target.loginId}', found ${matchingAccounts.length}.`
      );
    }
    if (matchingUsers.length !== 1 || matchingAccounts.length !== 1) continue;

    const user = matchingUsers[0];
    const account = matchingAccounts[0];

    if (String(account.user) !== id(user)) {
      conflicts.push(
        `Account '${target.loginId}' is not linked to User '${target.memberId}'.`
      );
    }
    if (user.name !== target.name) {
      conflicts.push(
        `User '${target.memberId}' name is '${user.name}', expected '${target.name}'.`
      );
    }
    if (user.status !== target.status) {
      conflicts.push(
        `User '${target.memberId}' status is '${user.status}', expected '${target.status}'.`
      );
    }
    if (user.isDemo !== false) {
      conflicts.push(`User '${target.memberId}' is not an exact non-demo target.`);
    }
    if (user.block !== target.block || user.room !== target.room) {
      conflicts.push(
        `User '${target.memberId}' block/room is ${user.block}/${user.room}, expected ${target.block}/${target.room}.`
      );
    }
    if (account.role !== target.role) {
      conflicts.push(
        `Account '${target.loginId}' role is '${account.role}', expected '${target.role}'.`
      );
    }
    if (account.isDemo !== false) {
      conflicts.push(`Account '${target.loginId}' is not an exact non-demo target.`);
    }
    if (!sameBlocks(account.managedBlocks, target.managedBlocks)) {
      conflicts.push(
        `Account '${target.loginId}' managedBlocks differ from the expected temporary values.`
      );
    }

    resolved.push({ target, user, account });
  }

  const userIds = resolved.map((entry) => id(entry.user));
  const linkedAccounts = userIds.length
    ? await Account.find({ user: { $in: userIds.map((v) => new mongoose.Types.ObjectId(v)) } })
        .select("_id loginId role isDemo user")
        .lean()
    : [];

  for (const entry of resolved) {
    const extra = linkedAccounts.filter(
      (account) => String(account.user) === id(entry.user) && String(account._id) !== id(entry.account)
    );
    if (extra.length > 0) {
      conflicts.push(
        `User '${entry.target.memberId}' has extra linked Account(s): ${extra
          .map((account) => account.loginId)
          .join(", ")}.`
      );
    }
  }

  return { resolved, conflicts };
};

const collectRelatedRecords = async (resolved) => {
  const userMap = new Map(resolved.map((entry) => [id(entry.user), entry.user]));
  const accountMap = new Map(resolved.map((entry) => [id(entry.account), entry.account]));
  const userIds = resolved.map((entry) => id(entry.user));
  const accountIds = resolved.map((entry) => id(entry.account));

  const mealRecords = userIds.length
    ? await MealRecord.find({ user: { $in: userIds.map((v) => new mongoose.Types.ObjectId(v)) } }).lean()
    : [];
  const mealRecordIds = new Set(mealRecords.map(id));

  const [depositRecords, audits, adminActions] = await Promise.all([
    userIds.length
      ? DepositRecord.find({ user: { $in: userIds.map((v) => new mongoose.Types.ObjectId(v)) } }).lean()
      : [],
    userIds.length || accountIds.length
      ? MealRecordAudit.find({
          $or: [
            { mealRecord: { $in: [...mealRecordIds].map((v) => new mongoose.Types.ObjectId(v)) } },
            { actorAccount: { $in: accountIds.map((v) => new mongoose.Types.ObjectId(v)) } },
          ],
        }).lean()
      : [],
    accountIds.length
      ? AdminAction.find({
          $or: [
            { actor: { $in: accountIds.map((v) => new mongoose.Types.ObjectId(v)) } },
            { target: { $in: accountIds.map((v) => new mongoose.Types.ObjectId(v)) } },
          ],
        }).lean()
      : [],
  ]);

  const conflicts = [];
  const plan = {
    users: [],
    accounts: [],
    mealRecords: [],
    depositRecords: [],
    audits: [],
    adminActions: [],
  };

  for (const entry of resolved) {
    plan.users.push(entry.user);
    plan.accounts.push(entry.account);
  }

  for (const record of mealRecords) {
    const user = userMap.get(String(record.user));
    if (record.isDemo === true) {
      conflicts.push(`MealRecord ${id(record)} is a Demo record and will not be deleted.`);
    } else if (!user) {
      conflicts.push(`MealRecord ${id(record)} does not map to a verified temporary user.`);
    } else if (record.block !== user.block) {
      conflicts.push(
        `MealRecord ${id(record)} block '${record.block}' does not match user '${user.memberId}' block '${user.block}'.`
      );
    } else {
      plan.mealRecords.push(record);
    }
  }

  for (const record of depositRecords) {
    if (record.isDemo === true) {
      conflicts.push(`DepositRecord ${id(record)} is a Demo record and will not be deleted.`);
    } else if (!userMap.has(String(record.user))) {
      conflicts.push(`DepositRecord ${id(record)} does not map to a verified temporary user.`);
    } else {
      plan.depositRecords.push(record);
    }
  }

  for (const record of audits) {
    const referencesTargetMeal = mealRecordIds.has(String(record.mealRecord));
    const actorIsTarget = accountMap.has(String(record.actorAccount));

    if (record.isDemo === true) {
      conflicts.push(`MealRecordAudit ${id(record)} is a Demo record and will not be deleted.`);
    } else if (referencesTargetMeal && actorIsTarget) {
      plan.audits.push(record);
    } else if (referencesTargetMeal || actorIsTarget) {
      conflicts.push(
        `MealRecordAudit ${id(record)} has mixed ownership (mealRecord=${String(record.mealRecord)}, actor=${String(record.actorAccount)}) and will not be deleted.`
      );
    }
  }

  for (const record of adminActions) {
    const actorIsTarget = accountMap.has(String(record.actor));
    const targetIsTarget = accountMap.has(String(record.target));

    if (actorIsTarget && targetIsTarget) {
      plan.adminActions.push(record);
    } else {
      conflicts.push(
        `AdminAction ${id(record)} involves a target account and an unrelated account and will not be deleted.`
      );
    }
  }

  return { plan, conflicts, userMap, mealRecords, depositRecords, audits, adminActions };
};

const deleteExact = async (Model, docs, extraFilter, label) => {
  if (docs.length === 0) return 0;
  const objectIds = docs.map((doc) => new mongoose.Types.ObjectId(id(doc)));
  const result = await Model.deleteMany({ _id: { $in: objectIds }, ...extraFilter });
  if (result.deletedCount !== docs.length) {
    console.error(
      `WARNING: ${label} expected ${docs.length} deletion(s) but confirmed ${result.deletedCount}.`
    );
    process.exitCode = 1;
  }
  return result.deletedCount;
};

const printReport = ({ resolved, plan, conflicts, related }) => {
  console.log(`MODE: ${APPLY ? "APPLY" : "DRY RUN (read-only)"}`);

  console.log("\n=== EXACT TARGET RECORDS FOUND ===");
  console.log(JSON.stringify(resolved.map((entry) => ({
    target: { memberId: entry.target.memberId, loginId: entry.target.loginId },
    user: userSummary(entry.user),
    account: accountSummary(entry.account),
    linked: String(entry.account.user) === id(entry.user),
  })), null, 2));

  console.log("\n=== RELATED RECORDS FOUND ===");
  console.log(JSON.stringify({
    mealRecords: related.mealRecords.map((record) => mealSummary(record, related.userMap)),
    depositRecords: related.depositRecords.map((record) => depositSummary(record, related.userMap)),
    mealRecordAudits: related.audits.map(auditSummary),
    adminActions: related.adminActions.map(actionSummary),
  }, null, 2));

  console.log("\n=== DELETION PLAN ===");
  console.log(JSON.stringify({
    users: plan.users.map((doc) => ({ id: id(doc), memberId: doc.memberId, name: doc.name })),
    accounts: plan.accounts.map((doc) => ({ id: id(doc), loginId: doc.loginId, role: doc.role })),
    mealRecords: plan.mealRecords.map((doc) => id(doc)),
    depositRecords: plan.depositRecords.map((doc) => id(doc)),
    mealRecordAudits: plan.audits.map((doc) => id(doc)),
    adminActions: plan.adminActions.map((doc) => id(doc)),
  }, null, 2));

  console.log("\n=== CONFLICTS / RISKS ===");
  console.log(conflicts.length === 0 ? "None detected." : conflicts.join("\n"));
};

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured. No database action was attempted.");
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const { resolved, conflicts: identityConflicts } = await verifyTargets();
  const collected = await collectRelatedRecords(resolved);
  const { plan, conflicts: relatedConflicts } = collected;
  const related = collected;
  const conflicts = [...identityConflicts, ...relatedConflicts];

  printReport({ resolved, plan, conflicts, related });

  if (APPLY) {
    if (conflicts.length > 0) {
      throw new Error("Apply aborted: unresolved conflicts detected. No records were deleted.");
    }

    const userIds = plan.users.map(id);
    const loginIds = TARGETS.map((target) => target.loginId);
    const memberIds = TARGETS.map((target) => target.memberId);
    const objectIds = (values) => values.map((value) => new mongoose.Types.ObjectId(value));

    const deleted = {
      mealRecordAudits: await deleteExact(MealRecordAudit, plan.audits, {}, "MealRecordAudit"),
      adminActions: await deleteExact(AdminAction, plan.adminActions, {}, "AdminAction"),
      mealRecords: await deleteExact(
        MealRecord,
        plan.mealRecords,
        { isDemo: false, user: { $in: objectIds(userIds) } },
        "MealRecord"
      ),
      depositRecords: await deleteExact(
        DepositRecord,
        plan.depositRecords,
        { isDemo: false, user: { $in: objectIds(userIds) } },
        "DepositRecord"
      ),
      accounts: await deleteExact(
        Account,
        plan.accounts,
        { isDemo: false, loginId: { $in: loginIds }, user: { $in: objectIds(userIds) } },
        "Account"
      ),
      users: await deleteExact(
        User,
        plan.users,
        { isDemo: false, memberId: { $in: memberIds } },
        "User"
      ),
    };

    console.log("\n=== APPLY RESULT ===");
    console.log(JSON.stringify(deleted, null, 2));
  } else {
    console.log("\nDry run only. Re-run with --apply after reviewing this report.");
  }
};

try {
  await run();
} catch (error) {
  console.error("Cleanup failed safely:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
