import mongoose from "mongoose";
import Account from "../models/Account.js";
import ManagerAssignment from "../models/ManagerAssignment.js";
import {
  getCurrentManagerMonth,
  getManagerAssignmentStatus,
  getRoleAfterManagerActivation,
  isValidManagerMonth,
} from "../utils/managerAssignmentRules.js";

const ACCOUNT_ROLES = ["member", "manager", "admin"];
const USER_FIELDS = "memberId name block room status";
const ACCOUNT_FIELDS = "loginId role isActive isDemo managedBlocks user";

const assignmentError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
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

const getLegacyManagers = async ({ exceptAccountId, session } = {}) => {
  const assignedAccounts = await ManagerAssignment.distinct("account", {}, session ? { session } : undefined);
  const query = {
    role: "manager",
    isActive: true,
    isDemo: { $ne: true },
    _id: { $nin: assignedAccounts },
  };
  if (exceptAccountId) query._id.$ne = exceptAccountId;

  return Account.find(query)
    .select(ACCOUNT_FIELDS)
    .populate("user", USER_FIELDS)
    .session(session || null)
    .lean();
};

const activateDueAssignment = async (now = new Date()) => {
  const currentMonth = getCurrentManagerMonth(now);
  const assignment = await ManagerAssignment.findOne({
    settledAt: null,
    startMonth: { $lte: currentMonth },
  })
    .sort({ startMonth: 1, createdAt: 1 })
    .lean();

  if (!assignment) return null;

  if (!assignment.activatedAt) {
    const target = await Account.findById(assignment.account)
      .select(ACCOUNT_FIELDS)
      .populate("user", USER_FIELDS)
      .lean();
    if (!isEligibleAccount(target)) return null;

    const earlierOpenAssignment = await ManagerAssignment.findOne({
      settledAt: null,
      startMonth: { $lt: assignment.startMonth },
    }).select("_id").lean();
    if (earlierOpenAssignment) return null;

    const legacyManagers = await getLegacyManagers({ exceptAccountId: assignment.account });
    if (legacyManagers.length > 0) return null;

    const activated = await ManagerAssignment.findOneAndUpdate(
      { _id: assignment._id, activatedAt: null, settledAt: null },
      { $set: { activatedAt: now } },
      { new: true }
    ).lean();
    if (!activated) return null;
  }

  const account = await Account.findById(assignment.account).select("role isActive").lean();
  if (account?.isActive && account.role === "member") {
    await Account.updateOne(
      { _id: assignment.account, role: "member", isActive: true },
      { $set: { role: getRoleAfterManagerActivation(account.role) } }
    );
  }

  return String(assignment.account);
};

export const resolveManagerAssignmentContext = async (account, now = new Date()) => {
  if (!account?._id) return account;

  const activatedAccountId = await activateDueAssignment(now);
  if (activatedAccountId === String(account._id) && account.role === "member") {
    account.role = getRoleAfterManagerActivation(account.role);
  }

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

  account.managerAssignmentStatus = status;
  account.hasManagerResponsibilities = Boolean(
    account.managedBlocks?.length ||
    status === "active" ||
    status === "awaiting_settlement"
  );
  return account;
};

export const createManagerAssignment = async ({ accountId, startMonth, createdBy, now = new Date() }) => {
  if (!mongoose.isValidObjectId(accountId)) {
    throw assignmentError("Choose a valid person to assign.");
  }
  if (!isValidManagerMonth(startMonth)) {
    throw assignmentError("Choose a valid responsibility start month.");
  }

  const currentMonth = getCurrentManagerMonth(now);
  if (startMonth < currentMonth) {
    throw assignmentError("The responsibility start month cannot be in the past.");
  }

  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const target = await Account.findOne({
        _id: accountId,
        isDemo: { $ne: true },
      })
        .select(ACCOUNT_FIELDS)
        .populate("user", USER_FIELDS)
        .session(session);

      if (!target || !isEligibleAccount(target)) {
        throw assignmentError("This person is not eligible for manager responsibility.");
      }

      const existingForAccount = await ManagerAssignment.exists({
        account: target._id,
        settledAt: null,
      }).session(session);
      if (existingForAccount) {
        throw assignmentError("This person already has an unsettled manager assignment.", 409);
      }

      const existingForMonth = await ManagerAssignment.exists({ startMonth }).session(session);
      if (existingForMonth) {
        throw assignmentError("A manager assignment already exists for that start month.", 409);
      }

      let activatedAt = null;
      if (startMonth === currentMonth) {
        const earlierOpenAssignment = await ManagerAssignment.exists({
          settledAt: null,
          startMonth: { $lte: currentMonth },
        }).session(session);
        const legacyManagers = await getLegacyManagers({
          exceptAccountId: target._id,
          session,
        });
        if (!earlierOpenAssignment && legacyManagers.length === 0) activatedAt = now;
      }

      const [assignment] = await ManagerAssignment.create(
        [{
          account: target._id,
          startMonth,
          activatedAt,
          createdBy,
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
        activatedAt,
        status: activatedAt ? "active" : "scheduled",
      };
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw assignmentError("A manager assignment already exists for that start month.", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return { success: true, assignment: created };
};

export const getManagerManagementData = async (now = new Date()) => {
  await activateDueAssignment(now);
  const currentMonth = getCurrentManagerMonth(now);
  const [accounts, allAssignments, openAssignments] = await Promise.all([
    Account.find({
      isDemo: { $ne: true },
      role: { $in: ACCOUNT_ROLES },
    })
      .select(ACCOUNT_FIELDS)
      .populate("user", USER_FIELDS)
      .sort({ role: 1, loginId: 1 })
      .lean(),
    ManagerAssignment.find({}).select("account startMonth").lean(),
    ManagerAssignment.find({ settledAt: null })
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
  const priorOpenMonths = openAssignments.map((item) => item.startMonth);
  const legacyManagerIds = new Set(accounts
    .filter((account) => account.role === "manager" && !allAssignedIds.has(String(account._id)))
    .map((account) => String(account._id)));
  const currentMonthHasPriorResponsibility = openAssignments.some(
    (assignment) => assignment.startMonth <= currentMonth
  );
  const currentMonthAlreadyAssigned = allAssignments.some(
    (assignment) => assignment.startMonth === currentMonth
  );

  const managers = openAssignments.map((assignment) => {
    const account = assignment.account;
    const hasEarlierOpenAssignment = priorOpenMonths.some((month) => month < assignment.startMonth);
    const waitingForSettlement = !assignment.activatedAt && (
      hasEarlierOpenAssignment ||
      [...legacyManagerIds].some((id) => id !== String(account?._id))
    );
    const status = waitingForSettlement
      ? "scheduled"
      : getManagerAssignmentStatus({ assignment, currentMonth });
    return {
      ...getPerson(account),
      assignmentId: String(assignment._id),
      startMonth: assignment.startMonth,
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
      activatedAt: null,
      status: "active",
      legacy: true,
      waitingForSettlement: false,
    });
  }

  const candidates = accounts.map((account) => ({
    ...getPerson(account),
    eligible: isEligibleAccount(account),
    assigned: assignedIds.has(String(account._id)),
    canStartCurrentMonth: !currentMonthHasPriorResponsibility &&
      !currentMonthAlreadyAssigned &&
      ![...legacyManagerIds].some((id) => id !== String(account._id)),
  }));

  return {
    success: true,
    currentMonth,
    managers,
    candidates,
  };
};
