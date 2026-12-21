import mongoose from "mongoose";
import MealCheckIn from "../models/MealCheckIn.js";
import MealRecord from "../models/MealRecord.js";
import MealRecordAudit from "../models/MealRecordAudit.js";
import MealRequest from "../models/MealRequest.js";
import User from "../models/User.js";
import { ensureDailyRequest } from "./mealRequestService.js";
import { hasManagerAccess } from "../utils/managerAccess.js";
import {
  getAvailableMealSlots,
  getMealBusinessDate,
  MEAL_SLOT_IDS,
} from "../utils/mealSetup.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";

let lastSchedulerSignature = "";

const checkInError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const getAuthorizedBlocks = (account) => {
  if (account?.role === "admin") return ["A", "B"];
  if (!hasManagerAccess(account)) {
    throw checkInError("Manager responsibility required.", 403);
  }
  const assignedBlocks = [...new Set((account.managedBlocks || []).filter((block) => ["A", "B"].includes(block)))];
  if (assignedBlocks.length) return assignedBlocks;
  if (["A", "B"].includes(account.user?.block)) return [account.user.block];
  throw checkInError("This manager has no assigned block.", 403);
};

const getExpectedEntryValues = (request, slot) => ({
  mealCount: request?.[slot]?.mealCount || 0,
  riceCount: request?.[slot]?.riceCount || 0,
  guestMealCount: request?.[`${slot}Guest`]?.mealCount || 0,
  guestRiceCount: request?.[`${slot}Guest`]?.riceCount || 0,
});

const getActualRecordValues = (record, slot) => ({
  mealCount: record?.[slot]?.mealCount || 0,
  riceCount: record?.[slot]?.riceCount || 0,
  guestMealCount: 0,
  guestRiceCount: 0,
});

const syncOnePendingCheckIn = async ({
  date,
  mealSlot,
  block,
  isDemo,
  users,
  requestByUser,
  recordByUser,
  CheckInModel,
}) => {
  const key = { date, mealSlot, block, isDemo };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await CheckInModel.findOne(key);
    if (existing?.status === "confirmed") return existing;

    const existingByUser = new Map(
      (existing?.entries || []).map((entry) => [String(entry.user), entry])
    );
    const entries = users.map((user) => {
      const userId = String(user._id);
      const prior = existingByUser.get(userId);
      const record = recordByUser.get(userId);
      const expected = getExpectedEntryValues(requestByUser.get(userId), mealSlot);
      const recordIsVerified = record?.[mealSlot]?.status === "verified";
      const actualLocked = Boolean(recordIsVerified || prior?.actualLocked);
      const actual = recordIsVerified
        ? getActualRecordValues(record, mealSlot)
        : prior?.managerModified
          ? {
            mealCount: prior.actual.mealCount || 0,
            riceCount: prior.actual.riceCount || 0,
            guestMealCount: prior.actual.guestMealCount || 0,
            guestRiceCount: prior.actual.guestRiceCount || 0,
          }
            : expected;
      const request = requestByUser.get(userId);
      return {
        user: user._id,
        memberId: user.memberId,
        name: user.name,
        room: user.room || "",
        block,
        requestCreatedAt: request?.createdAt || null,
        expected,
        actual,
        managerModified: Boolean(prior?.managerModified && !actualLocked),
        actualLocked,
      };
    }).sort((a, b) => {
      const aTime = a.requestCreatedAt ? new Date(a.requestCreatedAt).getTime() : 0;
      const bTime = b.requestCreatedAt ? new Date(b.requestCreatedAt).getTime() : 0;
      if (aTime !== bTime) return aTime - bTime;
      return 0;
    });

    if (!existing) {
      const checkIn = new CheckInModel({ ...key, status: "pending", entries });
      try {
        return await checkIn.save();
      } catch (error) {
        if (error?.code !== 11000) throw error;
        continue;
      }
    }

    const result = await CheckInModel.updateOne(
      { _id: existing._id, status: "pending", updatedAt: existing.updatedAt },
      { $set: { entries } }
    );
    if (result.matchedCount === 1) {
      return CheckInModel.findById(existing._id);
    }
  }
  throw checkInError("Meal check-in changed while it was being refreshed. Reload and try again.", 409);
};

export const syncMealCheckInsForDate = async ({
  date,
  now = new Date(),
  isDemo,
  UserModel = User,
  RequestModel = MealRequest,
  RecordModel = MealRecord,
  CheckInModel = MealCheckIn,
  EnsureRequest = ensureDailyRequest,
}) => {
  const today = getMealBusinessDate(now);
  if (date !== today) return [];
  const availableSlots = getAvailableMealSlots(now);
  if (!availableSlots.length) return [];

  const users = await UserModel.find({ status: "active", isDemo })
    .select("memberId name block room weeklyMealSetup weeklyRiceSetup mealPause")
    .lean();
  const ensuredRequests = await Promise.all(users.map((user) => EnsureRequest({
    user,
    date,
    isDemo,
    MealRequestModel: RequestModel,
  })));

  const userIds = users.map((user) => user._id);
  const records = await RecordModel.find({ user: { $in: userIds }, date, isDemo }).lean();
  const requestByUser = new Map(users.map((user, index) => {
    const request = ensuredRequests[index];
    if (!request) {
      throw new Error(`Daily meal request was not available for ${user.memberId}.`);
    }
    return [String(user._id), request];
  }));
  const recordByUser = new Map(records.map((record) => [String(record.user), record]));
  const usersByBlock = new Map([["A", []], ["B", []]]);
  for (const user of users) {
    if (usersByBlock.has(user.block)) usersByBlock.get(user.block).push(user);
  }

  const synced = [];
  for (const mealSlot of availableSlots) {
    for (const [block, blockUsers] of usersByBlock) {
      const checkIn = await syncOnePendingCheckIn({
        date,
        mealSlot,
        block,
        isDemo,
        users: blockUsers,
        requestByUser,
        recordByUser,
        CheckInModel,
      });
      if (checkIn) synced.push(checkIn);
    }
  }
  return synced;
};

export const startMealCheckInScheduler = () => {
  const runWhenScheduleChanges = async () => {
    const now = new Date();
    const date = getMealBusinessDate(now);
    const signature = `${date}:${getAvailableMealSlots(now).join(",")}`;
    if (signature === lastSchedulerSignature) return;

    await Promise.all([false, true].map((isDemo) => syncMealCheckInsForDate({
      date,
      now,
      isDemo,
    })));
    lastSchedulerSignature = signature;
  };

  const runAndLogErrors = () => {
    runWhenScheduleChanges().catch((error) => {
      console.error("Meal check-in schedule sync failed:", error.message);
    });
  };

  runAndLogErrors();
  const timer = setInterval(runAndLogErrors, 30_000);
  timer.unref?.();
  return timer;
};

const sumEntryValues = (entries, key) => entries.reduce((sum, entry) => (
  sum + (entry.actual[key] || 0)
), 0);

const sumExpectedValues = (entries, key) => entries.reduce((sum, entry) => (
  sum + (entry.expected[key] || 0)
), 0);

const summarizeCheckIn = (checkIn) => {
  const entries = checkIn.entries || [];
  const activeEntries = entries;
  return {
    id: String(checkIn._id),
    activityType: checkIn.activityType,
    date: checkIn.date,
    mealSlot: checkIn.mealSlot,
    block: checkIn.block,
    status: checkIn.status,
    updatedAt: checkIn.updatedAt,
    expectedTotals: {
      members: activeEntries.filter((entry) => entry.expected.mealCount > 0).length,
      meals: sumExpectedValues(entries, "mealCount"),
      rice: entries.reduce((sum, entry) => sum + (entry.expected.riceCount || 0), 0),
      guestMeals: sumExpectedValues(entries, "guestMealCount"),
      guestRice: entries.reduce((sum, entry) => sum + (entry.expected.guestRiceCount || 0), 0),
    },
    actualTotals: {
      members: activeEntries.filter((entry) => entry.actual.mealCount > 0).length,
      meals: sumEntryValues(entries, "mealCount"),
      rice: entries.reduce((sum, entry) => sum + (entry.actual.riceCount || 0), 0),
      guestMeals: sumEntryValues(entries, "guestMealCount"),
      guestRice: entries.reduce((sum, entry) => sum + (entry.actual.guestRiceCount || 0), 0),
    },
  };
};

export const getPendingMealCheckIns = async ({
  account,
  now = new Date(),
  CheckInModel = MealCheckIn,
}) => {
  const blocks = getAuthorizedBlocks(account);
  await syncMealCheckInsForDate({
    date: getMealBusinessDate(now),
    now,
    isDemo: Boolean(account.isDemo),
  });

  const checkIns = await CheckInModel.find({
    status: "pending",
    block: { $in: blocks },
    isDemo: Boolean(account.isDemo),
  }).sort({ date: 1, mealSlot: 1, block: 1 }).lean();
  return checkIns.map(summarizeCheckIn);
};

const findAuthorizedCheckIn = async ({ account, id, CheckInModel }) => {
  if (!mongoose.isValidObjectId(id)) throw checkInError("Choose a valid check-in.");
  const blocks = getAuthorizedBlocks(account);
  const checkIn = await CheckInModel.findOne({
    _id: id,
    block: { $in: blocks },
    isDemo: Boolean(account.isDemo),
  });
  if (!checkIn) throw checkInError("Check-in not found or access denied.", 404);
  return checkIn;
};

export const getMealCheckInDetails = async ({
  account,
  id,
  CheckInModel = MealCheckIn,
  UserModel = User,
}) => {
  const checkIn = await findAuthorizedCheckIn({ account, id, CheckInModel });
  const userIds = checkIn.entries.map((entry) => entry.user?._id || entry.user);
  const users = userIds.length
    ? await UserModel.find({ _id: { $in: userIds } }).select("_id profileImage").lean()
    : [];
  const profileImages = new Map(users.map((user) => [
    String(user._id),
    resolveStoredImagePath(user.profileImage || ""),
  ]));
  return {
    ...summarizeCheckIn(checkIn),
    entries: [...checkIn.entries].sort((a, b) => {
      const aTime = a.requestCreatedAt ? new Date(a.requestCreatedAt).getTime() : 0;
      const bTime = b.requestCreatedAt ? new Date(b.requestCreatedAt).getTime() : 0;
      if (aTime !== bTime) return aTime - bTime;
      return 0;
    }).map((entry) => ({
      userId: String(entry.user?._id || entry.user),
      profileImage: profileImages.get(String(entry.user?._id || entry.user)) || "",
      memberId: entry.memberId,
      name: entry.name,
      room: entry.room,
      block: entry.block,
      requestCreatedAt: entry.requestCreatedAt || null,
      expected: {
        mealCount: entry.expected.mealCount,
        riceCount: entry.expected.riceCount,
        guestMealCount: entry.expected.guestMealCount,
        guestRiceCount: entry.expected.guestRiceCount,
      },
      actual: {
        mealCount: entry.actual.mealCount,
        riceCount: entry.actual.riceCount,
        guestMealCount: entry.actual.guestMealCount,
        guestRiceCount: entry.actual.guestRiceCount,
      },
      managerModified: entry.managerModified,
      actualLocked: entry.actualLocked,
    })),
  };
};

const normalizeActual = (value, memberId) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw checkInError(`Actual meal data is required for ${memberId}.`);
  }
  const { mealCount, riceCount, guestMealCount, guestRiceCount } = value;
  if (!Number.isInteger(mealCount) || mealCount < 0) {
    throw checkInError(`${memberId}: meals must be a whole number zero or greater.`);
  }
  if (typeof riceCount !== "number" || !Number.isFinite(riceCount) || riceCount < 0) {
    throw checkInError(`${memberId}: rice quantity must be zero or a positive number.`);
  }
  if (mealCount === 0 && riceCount > 0) {
    throw checkInError(`${memberId}: rice cannot be recorded without a meal.`);
  }
  if (!Number.isInteger(guestMealCount) || guestMealCount < 0 || guestMealCount > 5) {
    throw checkInError(`${memberId}: guest meals must be from zero to five.`);
  }
  if (typeof guestRiceCount !== "number" || !Number.isFinite(guestRiceCount) || guestRiceCount < 0) {
    throw checkInError(`${memberId}: guest rice quantity must be zero or a positive number.`);
  }
  if (guestMealCount === 0 && guestRiceCount > 0) {
    throw checkInError(`${memberId}: guest rice cannot be recorded without guest meals.`);
  }
  return {
    mealCount,
    riceCount: Math.round(riceCount * 10000) / 10000,
    guestMealCount,
    guestRiceCount: Math.round(guestRiceCount * 10000) / 10000,
  };
};

export const updateMealCheckIn = async ({
  account,
  id,
  entries: submittedEntries,
  updatedAt,
  CheckInModel = MealCheckIn,
  RecordModel = MealRecord,
  UserModel = User,
}) => {
  if (!Array.isArray(submittedEntries)) throw checkInError("Member check-in data is required.");
  const checkIn = await findAuthorizedCheckIn({ account, id, CheckInModel });
  if (checkIn.status !== "pending") throw checkInError("Confirmed check-ins cannot be changed.", 409);
  const expectedUpdatedAt = new Date(updatedAt);
  if (!Number.isFinite(expectedUpdatedAt.getTime())) throw checkInError("Reload the check-in before saving.");
  if (checkIn.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    throw checkInError("This check-in changed. Reload it before saving.", 409);
  }

  const entryByUser = new Map(checkIn.entries.map((entry) => [String(entry.user), entry]));
  const submittedByUser = new Map();
  for (const submitted of submittedEntries) {
    const userId = String(submitted?.userId || "");
    if (!entryByUser.has(userId) || submittedByUser.has(userId)) {
      throw checkInError("The submitted members do not match this check-in.");
    }
    submittedByUser.set(userId, normalizeActual(submitted.actual, entryByUser.get(userId).memberId));
  }
  if (submittedByUser.size !== entryByUser.size) {
    throw checkInError("Include every member in the check-in.");
  }

  const ids = [...entryByUser.keys()];
  const [records, otherPendingCheckIns] = await Promise.all([
    RecordModel.find({
      user: { $in: ids },
      date: checkIn.date,
      isDemo: checkIn.isDemo,
    }).lean(),
    CheckInModel.find({
      _id: { $ne: checkIn._id },
      date: checkIn.date,
      block: checkIn.block,
      isDemo: checkIn.isDemo,
      status: "pending",
    }).lean(),
  ]);
  const recordByUser = new Map(records.map((record) => [String(record.user), record]));
  const pendingGuestByUser = new Map();
  for (const pending of otherPendingCheckIns) {
    for (const entry of pending.entries || []) {
      const userId = String(entry.user);
      if (entry.actualLocked) continue;
      pendingGuestByUser.set(
        userId,
        (pendingGuestByUser.get(userId) || 0) + (entry.actual?.guestMealCount || 0)
      );
    }
  }

  const nextEntries = checkIn.entries.map((entry) => {
    const userId = String(entry.user);
    if (entry.actualLocked) return entry;
    const actual = submittedByUser.get(userId);
    const recordedGuests = recordByUser.get(userId)?.guestMealCount || 0;
    if (recordedGuests + (pendingGuestByUser.get(userId) || 0) + actual.guestMealCount > 5) {
      throw checkInError(`${entry.memberId}: total guest meals for this date cannot exceed five.`);
    }
    entry.actual = actual;
    entry.managerModified = true;
    return entry;
  });

  const result = await CheckInModel.updateOne(
    { _id: checkIn._id, status: "pending", updatedAt: expectedUpdatedAt },
    { $set: { entries: nextEntries } }
  );
  if (result.modifiedCount !== 1) {
    throw checkInError("This check-in changed. Reload it before saving.", 409);
  }
  return getMealCheckInDetails({ account, id, CheckInModel, UserModel });
};

const getRecordStatus = (record) => {
  const verified = MEAL_SLOT_IDS.filter((slot) => record[slot]?.status === "verified").length;
  return verified === MEAL_SLOT_IDS.length
    ? "verified"
    : verified > 0
      ? "partial"
      : "not_recorded";
};

export const confirmMealCheckIn = async ({
  account,
  id,
  now = new Date(),
  CheckInModel = MealCheckIn,
  RecordModel = MealRecord,
  AuditModel = MealRecordAudit,
  startSession = () => mongoose.startSession(),
}) => {
  const initialCheckIn = await findAuthorizedCheckIn({ account, id, CheckInModel });
  if (initialCheckIn.status === "confirmed") {
    return { id: String(initialCheckIn._id), status: "confirmed", confirmedAt: initialCheckIn.confirmedAt };
  }
  if (!account?._id) throw checkInError("Authenticated manager required.", 403);

  const session = await startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const checkIn = await CheckInModel.findOne({
        _id: id,
        block: initialCheckIn.block,
        isDemo: Boolean(account.isDemo),
      }).session(session);
      if (!checkIn) throw checkInError("Check-in not found or access denied.", 404);
      if (checkIn.status === "confirmed") {
        result = {
          id: String(checkIn._id),
          status: "confirmed",
          confirmedAt: checkIn.confirmedAt,
        };
        return;
      }

      for (const entry of checkIn.entries) {
        if (entry.actualLocked) continue;
        let record = await RecordModel.findOne({
          user: entry.user,
          date: checkIn.date,
          isDemo: checkIn.isDemo,
        }).session(session);
        if (record?.[checkIn.mealSlot]?.status === "verified") {
          entry.actualLocked = true;
          entry.actual = getActualRecordValues(record, checkIn.mealSlot);
          continue;
        }

        const before = record ? record.toObject({ depopulate: true }) : null;
        if (!record) {
          record = new RecordModel({
            user: entry.user,
            date: checkIn.date,
            block: entry.block,
            isDemo: checkIn.isDemo,
          });
        }

        record[checkIn.mealSlot] = {
          status: "verified",
          mealCount: entry.actual.mealCount,
          riceCount: entry.actual.riceCount,
        };
        if (entry.actual.guestMealCount > 0) {
          const nextGuestCount = (record.guestMealCount || 0) + entry.actual.guestMealCount;
          if (nextGuestCount > 5) {
            throw checkInError(`${entry.memberId}: total guest meals for this date cannot exceed five.`);
          }
          record.guestMealCount = nextGuestCount;
          record.guestRiceCount = (record.guestRiceCount || 0) + entry.actual.guestRiceCount;
        }
        record.status = getRecordStatus(record);
        await record.save({ session });

        const after = record.toObject({ depopulate: true });
        await AuditModel.create([{
          mealRecord: record._id,
          actorAccount: account._id,
          action: before ? "update" : "create",
          before,
          after,
          reason: `Confirmed ${checkIn.mealSlot} check-in`,
          date: checkIn.date,
          block: entry.block,
          isDemo: checkIn.isDemo,
        }], { session });
        entry.actualLocked = true;
      }

      checkIn.status = "confirmed";
      checkIn.confirmedBy = account._id;
      checkIn.confirmedAt = now;
      await checkIn.save({ session });
      result = {
        id: String(checkIn._id),
        status: "confirmed",
        confirmedAt: checkIn.confirmedAt,
      };
    });
  } finally {
    await session.endSession();
  }
  return result;
};
