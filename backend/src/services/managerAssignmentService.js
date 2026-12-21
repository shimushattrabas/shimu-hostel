import mongoose from "mongoose";
import Account from "../models/Account.js";
import ManagerAssignment from "../models/ManagerAssignment.js";
import {
  getCurrentManagerMonth,
  getManagerAssignmentStatus,
  getRoleAfterManagerActivation,
  isValidManagerMonth,
} from "../utils/managerAssignmentRules.js";
import { hasManagerAccess } from "../utils/managerAccess.js";

const ACCOUNT_ROLES = ["member", "manager", "admin"];
const MANAGER_BLOCKS = ["A", "B"];
const USER_FIELDS = "memberId name block room status";
const ACCOUNT_FIELDS = "loginId role isActive isDemo managedBlocks user";

const assignmentError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getAppointingManagerBlock = (account) => {
  if (!hasManagerAccess(account)) {
    throw assignmentError("Active manager responsibility required.", 403);
  }
  const block = account.managerAssignmentBlock ||
    account.managedBlocks?.find((value) => MANAGER_BLOCKS.includes(value)) ||
    account.user?.block;
  if (!MANAGER_BLOCKS.includes(block)) {
    throw assignmentError("Your assigned manager block could not be determined.", 403);
  }
  return block;
};

const getPerson = (account) => {
  const user = account?.user;
  return {
    accountId: account?._id ? String(account._id) : "",
    name: user?.name || (account?.role === "admin" ? "Administrator account" : "Member account"),
    loginId: account?.loginId || "",
    memberId: user?.memberId || "",
    block: user?.block || "",
    room: user?.room || "",
    role: account?.role || "",
    accountActive: Boolean(account?.isActive),
    profileActive: !user || user.status === "active",
  };
};

const isEligibleAccount = (account) => Boolean(
  account?.isActive &&
  !account?.isDemo &&
  ACCOUNT_ROLES.includes(account?.role) &&
  (account.role === "admin" ? !account.user || account.user.status === "active" : account.user?.status === "active")
);

const getAccountBlocks = (account) => {
  const blocks = new Set((account?.managedBlocks || []).filter((block) => MANAGER_BLOCKS.includes(block)));
  if (MANAGER_BLOCKS.includes(account?.user?.block)) blocks.add(account.user.block);
  return [...blocks];
};

const getLegacyManagers = async ({
  exceptAccountId,
  block,
  session,
  AccountModel = Account,
  AssignmentModel = ManagerAssignment,
} = {}) => {
  const assignedAccounts = await AssignmentModel.distinct(
    "account",
    {},
    session ? { session } : undefined
  );
  const query = {
    role: "manager",
    isActive: true,
    isDemo: { $ne: true },
    _id: { $nin: assignedAccounts },
  };
  if (exceptAccountId) query._id.$ne = exceptAccountId;

  const accounts = await AccountModel.find(query)
    .select(ACCOUNT_FIELDS)
    .populate("user", USER_FIELDS)
    .session(session || null)
    .lean();
  if (!block) return accounts;
  return accounts.filter((account) => {
    const blocks = getAccountBlocks(account);
    return blocks.length === 0 || blocks.includes(block);
  });
};

const activateDueAssignments = async (
  now = new Date(),
  { AccountModel = Account, AssignmentModel = ManagerAssignment } = {}
) => {
  const currentMonth = getCurrentManagerMonth(now);
  for (const block of MANAGER_BLOCKS) {
    const assignment = await AssignmentModel.findOne({
      settledAt: null,
      block,
      startMonth: { $lte: currentMonth },
    })
      .sort({ startMonth: 1, createdAt: 1 })
      .lean();
    if (!assignment) continue;

    if (!assignment.activatedAt) {
      const target = await AccountModel.findById(assignment.account)
        .select(ACCOUNT_FIELDS)
        .populate("user", USER_FIELDS)
        .lean();
      if (!isEligibleAccount(target)) continue;

      const earlierOpenAssignment = await AssignmentModel.findOne({
        settledAt: null,
        block,
        startMonth: { $lt: assignment.startMonth },
      }).select("_id").lean();
      if (earlierOpenAssignment) continue;

      const legacyManagers = await getLegacyManagers({
        exceptAccountId: assignment.account,
        block,
        AccountModel,
        AssignmentModel,
      });
      if (legacyManagers.length > 0) continue;

      const activated = await AssignmentModel.findOneAndUpdate(
        { _id: assignment._id, activatedAt: null, settledAt: null },
        { $set: { activatedAt: now } },
        { new: true }
      ).lean();
      if (!activated) continue;
    }

    const account = await AccountModel.findById(assignment.account).select("role isActive").lean();
    if (account?.isActive && account.role === "member") {
      await AccountModel.updateOne(
        { _id: assignment.account, role: "member", isActive: true },
        { $set: { role: getRoleAfterManagerActivation(account.role) } }
      );
    }
  }
};

export const resolveManagerAssignmentContext = async (account, now = new Date()) => {
  if (!account?._id) return account;

  await activateDueAssignments(now);

  const assignment = await ManagerAssignment.findOne({
    account: account._id,
    settledAt: null,
  })
    .sort({ startMonth: -1 })
    .lean();
  const currentMonth = getCurrentManagerMonth(now);
  const status = assignment
    ? getManagerAssignmentStatus({ assignment, currentMonth })
    : null;

  if (assignment?.activatedAt && assignment.startMonth <= currentMonth && account.role === "member") {
    account.role = getRoleAfterManagerActivation(account.role);
  }
  account.managerAssignmentStatus = status;
  account.hasManagerResponsibilities = Boolean(
    account.managedBlocks?.length ||
    status === "active" ||
    status === "awaiting_settlement"
  );
  account.managerAssignmentBlock = assignment?.block ||
    account.managedBlocks?.find((block) => MANAGER_BLOCKS.includes(block)) ||
    account.user?.block ||
    null;
  return account;
};

export const createManagerAssignment = async ({
  accountId,
  startMonth,
  block,
  actor,
  now = new Date(),
  AccountModel = Account,
  AssignmentModel = ManagerAssignment,
  startSession = () => mongoose.startSession(),
}) => {
  if (!actor?._id) {
    throw assignmentError("An authenticated appointing account is required.", 403);
  }
  if (!mongoose.isValidObjectId(accountId)) {
    throw assignmentError("Choose a valid person to assign.");
  }
  if (!MANAGER_BLOCKS.includes(block)) {
    throw assignmentError("Choose Block A or Block B for this assignment.");
  }
  const isAdmin = actor.role === "admin";
  if (!isAdmin && getAppointingManagerBlock(actor) !== block) {
    throw assignmentError("You can appoint a manager only for your assigned block.", 403);
  }
  if (!isValidManagerMonth(startMonth)) {
    throw assignmentError("Choose a valid responsibility start month.");
  }

  const currentMonth = getCurrentManagerMonth(now);
  if (startMonth < currentMonth) {
    throw assignmentError("The responsibility start month cannot be in the past.");
  }

  const session = await startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const target = await AccountModel.findOne({
        _id: accountId,
        isDemo: { $ne: true },
      })
        .select(ACCOUNT_FIELDS)
        .populate("user", USER_FIELDS)
        .session(session);

      if (!target || !isEligibleAccount(target)) {
        throw assignmentError("This person is not eligible for manager responsibility.");
      }
      if (target.user && target.user.block !== block) {
        throw assignmentError(`The selected member does not belong to Block ${block}.`);
      }
      if (!isAdmin && !["member", "manager"].includes(target.role)) {
        throw assignmentError("Managers can appoint only an eligible member in their block.");
      }

      const existingForAccount = await AssignmentModel.exists({
        account: target._id,
        settledAt: null,
      }).session(session);
      if (existingForAccount) {
        throw assignmentError("This person already has an unsettled manager assignment.", 409);
      }

      const existingForMonth = await AssignmentModel.exists({
        startMonth,
        block,
        settledAt: null,
      }).session(session);
      if (existingForMonth) {
        throw assignmentError(`A Block ${block} manager is already assigned for that month.`, 409);
      }

      let activatedAt = null;
      if (startMonth === currentMonth) {
        const earlierOpenAssignment = await AssignmentModel.exists({
          settledAt: null,
          block,
          startMonth: { $lte: currentMonth },
        }).session(session);
        const legacyManagers = await getLegacyManagers({
          exceptAccountId: target._id,
          block,
          session,
          AccountModel,
          AssignmentModel,
        });
        if (!earlierOpenAssignment && legacyManagers.length === 0) activatedAt = now;
      }

      const [assignment] = await AssignmentModel.create(
        [{
          account: target._id,
          startMonth,
          block,
          activatedAt,
          createdBy: actor._id,
        }],
        { session }
      );

      if (activatedAt && target.role === "member") {
        target.role = getRoleAfterManagerActivation(target.role);
        await target.save({ session });
      }

      created = {
        assignmentId: String(assignment._id),
        accountId: String(target._id),
        startMonth,
        block,
        activatedAt,
        status: activatedAt ? "active" : "scheduled",
      };
    });
  } catch (error) {
    if (error?.code === 11000) {
      if (error.keyPattern?.startMonth && error.keyPattern?.block) {
        throw assignmentError(`A Block ${block} manager is already assigned for that month.`, 409);
      }
      if (error.keyPattern?.account) {
        throw assignmentError("This person already has an unsettled manager assignment.", 409);
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return { success: true, assignment: created };
};

export const replaceManagerAssignment = async ({
  assignmentId,
  accountId,
  replacedBy,
  now = new Date(),
  AccountModel = Account,
  AssignmentModel = ManagerAssignment,
  startSession = () => mongoose.startSession(),
}) => {
  if (!mongoose.isValidObjectId(assignmentId) || !mongoose.isValidObjectId(accountId)) {
    throw assignmentError("Choose a valid manager assignment and person.");
  }

  const currentMonth = getCurrentManagerMonth(now);
  const session = await startSession();
  let replacement;

  try {
    await session.withTransaction(async () => {
      const previous = await AssignmentModel.findOne({
        _id: assignmentId,
        settledAt: null,
      }).session(session).lean();
      if (!previous) throw assignmentError("This open manager assignment was not found.", 404);
      if (previous.startMonth < currentMonth) {
        throw assignmentError("A past-month assignment cannot be replaced.", 409);
      }
      if (String(previous.account) === String(accountId)) {
        throw assignmentError("Choose a different person to replace this manager.");
      }

      const target = await AccountModel.findOne({
        _id: accountId,
        isDemo: { $ne: true },
      })
        .select(ACCOUNT_FIELDS)
        .populate("user", USER_FIELDS)
        .session(session);
      if (!target || !isEligibleAccount(target)) {
        throw assignmentError("This person is not eligible for manager responsibility.");
      }
      if (target.user && target.user.block !== previous.block) {
        throw assignmentError(`The selected member does not belong to Block ${previous.block}.`);
      }

      const existingForAccount = await AssignmentModel.exists({
        account: target._id,
        settledAt: null,
      }).session(session);
      if (existingForAccount) {
        throw assignmentError("This person already has an unsettled manager assignment.", 409);
      }

      const closed = await AssignmentModel.findOneAndUpdate(
        { _id: previous._id, settledAt: null },
        { $set: { settledAt: now, settledBy: replacedBy, closureReason: "replaced" } },
        { new: true, session }
      ).lean();
      if (!closed) throw assignmentError("This manager assignment has already changed.", 409);

      let activatedAt = null;
      if (previous.startMonth === currentMonth) {
        const earlierOpenAssignment = await AssignmentModel.exists({
          settledAt: null,
          block: previous.block,
          startMonth: { $lte: currentMonth },
        }).session(session);
        const legacyManagers = await getLegacyManagers({
          exceptAccountId: target._id,
          block: previous.block,
          session,
          AccountModel,
          AssignmentModel,
        });
        if (!earlierOpenAssignment && legacyManagers.length === 0) activatedAt = now;
      }

      const [assignment] = await AssignmentModel.create(
        [{
          account: target._id,
          startMonth: previous.startMonth,
          block: previous.block,
          activatedAt,
          createdBy: replacedBy,
        }],
        { session }
      );

      if (activatedAt && target.role === "member") {
        target.role = getRoleAfterManagerActivation(target.role);
        await target.save({ session });
      }

      replacement = {
        assignmentId: String(assignment._id),
        replacedAssignmentId: String(previous._id),
        accountId: String(target._id),
        startMonth: previous.startMonth,
        block: previous.block,
        activatedAt,
        status: activatedAt ? "active" : "scheduled",
      };
    });
  } catch (error) {
    if (error?.code === 11000) {
      if (error.keyPattern?.startMonth && error.keyPattern?.block) {
        throw assignmentError("A manager assignment already exists for that month and block.", 409);
      }
      if (error.keyPattern?.account) {
        throw assignmentError("This person already has an unsettled manager assignment.", 409);
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return { success: true, assignment: replacement };
};

export const getManagerManagementData = async (
  now = new Date(),
  { AccountModel = Account, AssignmentModel = ManagerAssignment } = {}
) => {
  await activateDueAssignments(now, { AccountModel, AssignmentModel });
  const currentMonth = getCurrentManagerMonth(now);
  const [accounts, allAssignments, openAssignments] = await Promise.all([
    AccountModel.find({
      isDemo: { $ne: true },
      role: { $in: ACCOUNT_ROLES },
    })
      .select(ACCOUNT_FIELDS)
      .populate("user", USER_FIELDS)
      .sort({ role: 1, loginId: 1 })
      .lean(),
    AssignmentModel.find({})
      .select("account startMonth block settledAt closureReason")
      .lean(),
    AssignmentModel.find({ settledAt: null })
      .populate({
        path: "account",
        select: ACCOUNT_FIELDS,
        populate: { path: "user", select: USER_FIELDS },
      })
      .sort({ startMonth: 1, createdAt: 1 })
      .lean(),
  ]);

  const allAssignedIds = new Set(allAssignments.map((item) => String(item.account)));
  const assignedIds = new Set(openAssignments.map((item) => String(item.account?._id)));
  const legacyManagers = accounts
    .filter((account) => account.role === "manager" && !allAssignedIds.has(String(account._id)))
    .map((account) => ({
      id: String(account._id),
      blocks: getAccountBlocks(account),
    }));
  const hasLegacyManagerInBlock = (block, exceptAccountId) => legacyManagers.some(
    (manager) => manager.id !== String(exceptAccountId) &&
      (manager.blocks.length === 0 || manager.blocks.includes(block))
  );

  const managers = openAssignments.map((assignment) => {
    const account = assignment.account;
    const hasEarlierOpenAssignment = openAssignments.some((other) => (
      other.block === assignment.block &&
      other.startMonth < assignment.startMonth
    ));
    const waitingForSettlement = !assignment.activatedAt && (
      hasEarlierOpenAssignment ||
      hasLegacyManagerInBlock(assignment.block, account?._id)
    );
    const status = waitingForSettlement
      ? "scheduled"
      : getManagerAssignmentStatus({ assignment, currentMonth });
    return {
      ...getPerson(account),
      assignmentId: String(assignment._id),
      startMonth: assignment.startMonth,
      assignmentBlock: assignment.block,
      activatedAt: assignment.activatedAt,
      status,
      waitingForSettlement,
    };
  });

  for (const account of accounts) {
    if (account.role !== "manager" || allAssignedIds.has(String(account._id))) continue;
    managers.push({
      ...getPerson(account),
      assignmentId: null,
      startMonth: "",
      assignmentBlock: "",
      activatedAt: null,
      status: "active",
      legacy: true,
      waitingForSettlement: false,
    });
  }

  const candidates = accounts.map((account) => {
    const canStartCurrentMonthByBlock = Object.fromEntries(MANAGER_BLOCKS.map((block) => {
      const hasPriorOpenAssignment = openAssignments.some(
        (assignment) => assignment.block === block && assignment.startMonth <= currentMonth
      );
      const alreadyAssignedThisMonth = allAssignments.some(
        (assignment) => assignment.block === block &&
          assignment.startMonth === currentMonth &&
          assignment.settledAt == null
      );
      return [
        block,
        !hasPriorOpenAssignment &&
          !alreadyAssignedThisMonth &&
          !hasLegacyManagerInBlock(block, account._id),
      ];
    }));

    return {
      ...getPerson(account),
      eligible: isEligibleAccount(account),
      assigned: assignedIds.has(String(account._id)),
      canStartCurrentMonthByBlock,
      canStartCurrentMonth: Object.values(canStartCurrentMonthByBlock).some(Boolean),
    };
  });

  return {
    success: true,
    currentMonth,
    managers,
    candidates,
  };
};

export const getManagerAssignmentOptions = async ({
  account,
  now = new Date(),
  AccountModel = Account,
  AssignmentModel = ManagerAssignment,
}) => {
  if (account?.role === "admin") {
    return getManagerManagementData(now, { AccountModel, AssignmentModel });
  }
  const block = getAppointingManagerBlock(account);
  const data = await getManagerManagementData(now, { AccountModel, AssignmentModel });
  return {
    ...data,
    authorizedBlock: block,
    managers: data.managers.filter((manager) => (
      manager.assignmentBlock === block || (manager.legacy && manager.block === block)
    )),
    candidates: data.candidates.filter((candidate) => (
      ["member", "manager"].includes(candidate.role) && candidate.block === block
    )),
  };
};
