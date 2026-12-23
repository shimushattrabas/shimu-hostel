import mongoose from "mongoose";

import RiceContribution from "../models/RiceContribution.js";
import RiceDistribution from "../models/RiceDistribution.js";
import User from "../models/User.js";
import { getDateKeyInTimeZone } from "../utils/date.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";
import { hasManagerAccess } from "../utils/managerAccess.js";

const BUSINESS_TIME_ZONE = "Asia/Dhaka";
const blocks = ["A", "B"];
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const riceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const ensureManagerAccess = (account) => {
  if (
    !hasManagerAccess(account) &&
    !(account?.role === "admin" && (account.hasManagerResponsibilities || account.managedBlocks?.length))
  ) {
    throw riceError("Manager responsibility required.", 403);
  }
};

const getAuthorizedBlocks = (account) => {
  ensureManagerAccess(account);
  const managedBlocks = (account.managedBlocks || []).filter((block) => blocks.includes(block));
  const assignmentBlock = blocks.includes(account.managerAssignmentBlock)
    ? account.managerAssignmentBlock
    : null;

  if (account.role === "admin") {
    const assigned = new Set(managedBlocks);
    if (assignmentBlock) assigned.add(assignmentBlock);
    return blocks.filter((block) => assigned.has(block));
  }
  if (assignmentBlock) return [assignmentBlock];
  if (managedBlocks.length) return blocks.filter((block) => managedBlocks.includes(block));
  return blocks.includes(account.user?.block) ? [account.user.block] : [];
};

const getScope = (account, requestedBlock) => {
  const availableBlocks = getAuthorizedBlocks(account);
  if (!availableBlocks.length) {
    throw riceError("An assigned rice management block could not be determined.", 403);
  }
  if (requestedBlock !== undefined && !blocks.includes(requestedBlock)) {
    throw riceError("Choose a valid block.");
  }
  const block = requestedBlock || (
    availableBlocks.includes(account.managerAssignmentBlock)
      ? account.managerAssignmentBlock
      : availableBlocks[0]
  );
  if (!availableBlocks.includes(block)) {
    throw riceError("You are not authorized to manage rice for this block.", 403);
  }
  return { isDemo: Boolean(account.isDemo), block, availableBlocks };
};

const validateDate = (date, label) => {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw riceError(`Choose a valid ${label}.`);
  }
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw riceError(`Choose a valid ${label}.`);
  }
};

const toRiceUnits = (value) => {
  const quantity = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    !Number.isFinite(quantity * 10000)
  ) {
    throw riceError("Enter a positive rice quantity in pots.");
  }
  const units = Math.round(quantity * 10000);
  if (!Number.isSafeInteger(units) || Math.abs(quantity * 10000 - units) > 1e-6) {
    throw riceError("Rice quantities may have no more than four decimal places.");
  }
  return units;
};

const toRiceAdjustmentUnits = (value) => {
  const quantity = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (
    !Number.isFinite(quantity) ||
    quantity === 0 ||
    !Number.isFinite(quantity * 10000)
  ) {
    throw riceError("Enter a non-zero rice quantity in pots.");
  }
  const units = Math.round(quantity * 10000);
  if (!Number.isSafeInteger(units) || Math.abs(quantity * 10000 - units) > 1e-6) {
    throw riceError("Rice quantities may have no more than four decimal places.");
  }
  return units;
};

const fromRiceUnits = (units) => Math.round(units) / 10000;

const validateIdempotencyKey = (value) => {
  if (typeof value !== "string" || value.trim().length < 8 || value.trim().length > 128) {
    throw riceError("Refresh the form and try again.");
  }
  return value.trim();
};

const validateObjectId = (value) => {
  if (!mongoose.isObjectIdOrHexString(value)) throw riceError("Invalid member.", 400);
};

const formatMember = (member) => ({
  id: String(member._id),
  memberId: member.memberId || "",
  name: member.name,
  block: member.block,
  room: member.room,
  profileImage: resolveStoredImagePath(
    member.profileImage || "",
    member.updatedAt ? String(new Date(member.updatedAt).getTime()) : ""
  ),
  coverImage: resolveStoredImagePath(
    member.coverImage || "",
    member.updatedAt ? String(new Date(member.updatedAt).getTime()) : ""
  ),
});

const getRiceTotals = async ({
  isDemo,
  block,
  ContributionModel,
  DistributionModel,
  session,
}) => {
  let contributionsQuery = ContributionModel.find({ isDemo, block }).select("member quantity");
  let distributionsQuery = DistributionModel.find({ isDemo, block }).select("date quantity note createdAt");
  let unassignedContributionsQuery = ContributionModel.find({
    isDemo,
    block: { $exists: false },
  }).select("_id");
  let unassignedDistributionsQuery = DistributionModel.find({
    isDemo,
    block: { $exists: false },
  }).select("_id");
  if (session) {
    contributionsQuery = contributionsQuery.session(session);
    distributionsQuery = distributionsQuery.session(session);
    unassignedContributionsQuery = unassignedContributionsQuery.session(session);
    unassignedDistributionsQuery = unassignedDistributionsQuery.session(session);
  }
  const [contributions, distributions, unassignedContributions, unassignedDistributions] = await Promise.all([
    contributionsQuery.lean(),
    distributionsQuery.lean(),
    unassignedContributionsQuery.lean(),
    unassignedDistributionsQuery.lean(),
  ]);
  const totalCollectedUnits = contributions.reduce(
    (total, record) => total + toRiceAdjustmentUnits(record.quantity),
    0
  );
  const distributionUnits = distributions.reduce(
    (total, record) => total + toRiceUnits(record.quantity),
    0
  );
  return {
    contributions,
    distributions,
    unassignedLegacyCount: unassignedContributions.length + unassignedDistributions.length,
    totalCollectedUnits,
    distributionUnits,
    summary: {
      totalCollected: fromRiceUnits(totalCollectedUnits),
      totalDistributed: fromRiceUnits(distributionUnits),
      remainingBalance: fromRiceUnits(totalCollectedUnits - distributionUnits),
    },
  };
};

export const getManagerRiceDashboard = async ({
  account,
  now = new Date(),
  block: requestedBlock,
  UserModel = User,
  ContributionModel = RiceContribution,
  DistributionModel = RiceDistribution,
}) => {
  const scope = getScope(account, requestedBlock);
  const [members, totals] = await Promise.all([
    UserModel.find({ status: "active", isDemo: scope.isDemo, block: scope.block })
      .select("_id memberId name block room profileImage coverImage updatedAt")
      .lean(),
    getRiceTotals({
      isDemo: scope.isDemo,
      block: scope.block,
      ContributionModel,
      DistributionModel,
    }),
  ]);
  const totalsByMember = new Map();
  for (const contribution of totals.contributions) {
    const memberId = String(contribution.member);
    totalsByMember.set(
      memberId,
      (totalsByMember.get(memberId) || 0) + toRiceAdjustmentUnits(contribution.quantity)
    );
  }
  const groupedMembers = [{
    block: scope.block,
    members: members
      .map((member) => ({
        ...formatMember(member),
        totalContributed: fromRiceUnits(totalsByMember.get(String(member._id)) || 0),
      }))
      .sort((left, right) => (
        collator.compare(left.room || "", right.room || "") ||
        collator.compare(left.memberId || "", right.memberId || "") ||
        collator.compare(left.name || "", right.name || "")
      )),
  }];
  const currentDate = getDateKeyInTimeZone(now, BUSINESS_TIME_ZONE);

  return {
    meta: {
      timeZone: BUSINESS_TIME_ZONE,
      currentDate,
      block: scope.block,
      availableBlocks: scope.availableBlocks,
      unassignedLegacyCount: totals.unassignedLegacyCount,
    },
    summary: totals.summary,
    blocks: groupedMembers,
  };
};

export const getManagerRiceMemberDetail = async ({
  account,
  memberId,
  block: requestedBlock,
  UserModel = User,
  ContributionModel = RiceContribution,
}) => {
  const scope = getScope(account, requestedBlock);
  validateObjectId(memberId);
  const member = await UserModel.findOne({
    _id: memberId,
    status: "active",
    isDemo: scope.isDemo,
    block: scope.block,
  })
    .select("_id memberId name block room profileImage coverImage updatedAt")
    .lean();
  if (!member) throw riceError("Active member not found in your manager scope.", 404);
  const contributions = await ContributionModel.find({
    member: member._id,
    isDemo: scope.isDemo,
    block: scope.block,
  })
    .select("_id date quantity createdAt")
    .sort({ date: -1, createdAt: -1, _id: -1 })
    .lean();
  const totalUnits = contributions.reduce((total, record) => total + toRiceAdjustmentUnits(record.quantity), 0);
  return {
    member: { ...formatMember(member), totalContributed: fromRiceUnits(totalUnits) },
    contributions: contributions.map((record) => ({
      id: String(record._id),
      date: record.date,
      quantity: record.quantity,
      createdAt: record.createdAt,
    })),
  };
};

export const getManagerRiceDistributions = async ({
  account,
  block: requestedBlock,
  ContributionModel = RiceContribution,
  DistributionModel = RiceDistribution,
}) => {
  const scope = getScope(account, requestedBlock);
  const totals = await getRiceTotals({
    isDemo: scope.isDemo,
    block: scope.block,
    ContributionModel,
    DistributionModel,
  });
  const chronological = [...totals.distributions].sort((left, right) => (
    left.date.localeCompare(right.date) ||
    new Date(left.createdAt || 0) - new Date(right.createdAt || 0) ||
    String(left._id).localeCompare(String(right._id))
  ));
  let runningUnits = 0;
  const distributions = chronological.map((record) => {
    runningUnits += toRiceUnits(record.quantity);
    return {
      id: String(record._id),
      date: record.date,
      quantity: record.quantity,
      note: record.note || "",
      createdAt: record.createdAt,
      totalDistributedToDate: fromRiceUnits(runningUnits),
    };
  }).reverse();
  return {
    block: scope.block,
    availableBlocks: scope.availableBlocks,
    unassignedLegacyCount: totals.unassignedLegacyCount,
    summary: totals.summary,
    distributions,
  };
};

const findActiveMember = async ({ memberId, isDemo, block, UserModel, session }) => UserModel.findOne({
  _id: memberId,
  status: "active",
  isDemo,
  block,
})
  .select("_id")
  .session(session)
  .lean();

export const createManagerRiceContribution = async ({
  account,
  memberId,
  block: requestedBlock,
  date,
  quantity: rawQuantity,
  idempotencyKey: rawIdempotencyKey,
  UserModel = User,
  ContributionModel = RiceContribution,
  startSession = () => mongoose.startSession(),
}) => {
  const scope = getScope(account, requestedBlock);
  validateObjectId(memberId);
  validateDate(date, "contribution date");
  const quantityUnits = toRiceAdjustmentUnits(rawQuantity);
  const quantity = fromRiceUnits(quantityUnits);
  const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);
  const session = await startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const member = await findActiveMember({
        memberId,
        isDemo: scope.isDemo,
        block: scope.block,
        UserModel,
        session,
      });
      if (!member) throw riceError("Active member not found in your manager scope.", 404);
      const lockResult = await UserModel.updateOne(
        { _id: member._id, status: "active", isDemo: scope.isDemo, block: scope.block },
        { $inc: { __v: 1 } },
        { session, timestamps: false }
      );
      if (!lockResult.matchedCount) throw riceError("Active member not found in your manager scope.", 404);
      const existing = await ContributionModel.findOne({
        member: member._id,
        isDemo: scope.isDemo,
        idempotencyKey,
      }).session(session).lean();
      if (existing) {
        if (
          existing.block !== scope.block ||
          existing.date !== date ||
            toRiceAdjustmentUnits(existing.quantity) !== quantityUnits
        ) {
          throw riceError("This contribution request was already used. Refresh and try again.", 409);
        }
        result = { contribution: existing, duplicate: true };
        return;
      }
      const [contribution] = await ContributionModel.create([{
        member: member._id,
        block: scope.block,
        date,
        quantity,
        createdBy: account._id,
        idempotencyKey,
        isDemo: scope.isDemo,
      }], { session });
      result = { contribution, duplicate: false };
    });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await ContributionModel.findOne({
        member: memberId,
        isDemo: scope.isDemo,
        idempotencyKey,
      }).lean();
      if (
        existing &&
        existing.block === scope.block &&
        existing.date === date &&
        toRiceAdjustmentUnits(existing.quantity) === quantityUnits
      ) {
        return { contribution: existing, duplicate: true };
      }
      if (existing) throw riceError("This contribution request was already used. Refresh and try again.", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return result;
};

export const updateManagerRiceContribution = async ({
  account,
  memberId,
  contributionId,
  block: requestedBlock,
  date,
  quantity: rawQuantity,
  UserModel = User,
  ContributionModel = RiceContribution,
  startSession = () => mongoose.startSession(),
}) => {
  const scope = getScope(account, requestedBlock);
  validateObjectId(memberId);
  validateObjectId(contributionId);
  validateDate(date, "contribution date");
  const quantityUnits = toRiceAdjustmentUnits(rawQuantity);
  const quantity = fromRiceUnits(quantityUnits);
  const session = await startSession();
  let updated;

  try {
    await session.withTransaction(async () => {
      const member = await findActiveMember({
        memberId,
        isDemo: scope.isDemo,
        block: scope.block,
        UserModel,
        session,
      });
      if (!member) throw riceError("Active member not found in your manager scope.", 404);

      const existing = await ContributionModel.findOne({
        _id: contributionId,
        member: member._id,
        block: scope.block,
        isDemo: scope.isDemo,
      }).session(session);
      if (!existing) throw riceError("Rice contribution record not found.", 404);

      existing.date = date;
      existing.quantity = quantity;
      existing.createdBy = existing.createdBy;
      await existing.save({ session });
      updated = existing;
    });
  } finally {
    await session.endSession();
  }

  return { contribution: updated };
};

export const createManagerRiceDistribution = async ({
  account,
  block: requestedBlock,
  date,
  quantity: rawQuantity,
  note: rawNote = "",
  idempotencyKey: rawIdempotencyKey,
  DistributionModel = RiceDistribution,
}) => {
  const scope = getScope(account, requestedBlock);
  validateDate(date, "distribution date");
  const quantity = fromRiceUnits(toRiceUnits(rawQuantity));
  if (typeof rawNote !== "string" || rawNote.trim().length > 160) {
    throw riceError("Distribution note must be 160 characters or fewer.");
  }
  const note = rawNote.trim();
  const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);

  try {
    const [distribution] = await DistributionModel.create([{
      date,
      block: scope.block,
      quantity,
      note,
      createdBy: account._id,
      idempotencyKey,
      isDemo: scope.isDemo,
    }]);
    return { distribution, duplicate: false };
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await DistributionModel.findOne({
      isDemo: scope.isDemo,
      idempotencyKey,
    }).lean();
    if (!existing) throw error;
    if (
      existing.date !== date ||
      toRiceUnits(existing.quantity) !== toRiceUnits(quantity) ||
      (existing.note || "") !== note
    ) {
      throw riceError("This distribution request was already used. Refresh and try again.", 409);
    }
    return { distribution: existing, duplicate: true };
  }
};
