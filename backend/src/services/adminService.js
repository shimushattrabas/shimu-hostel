import mongoose from "mongoose";

import Account from "../models/Account.js";
import User from "../models/User.js";
import AdminAction from "../models/AdminAction.js";
import { hashPassword } from "../utils/password.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";

const RECOVERY_DAYS = 7;
const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MEMBER_ID_PATTERN = /^SH-(\d+)$/;
const MAX_MEMBER_ID_ATTEMPTS = 5;
const ALLOWED_MEMBER_STATUSES = ["active", "ex_member"];

const createRecoveryDeadline = () => {
  return new Date(
    Date.now() + RECOVERY_DAYS * 24 * 60 * 60 * 1000
  );
};

// Promote an existing Member to Admin
export const grantAdminRole = async ({
  actorId,
  targetAccountId
}) => {
  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {

      // Verify the Admin performing the action
      const actor = await Account.findById(actorId).session(session);

      if (!actor || !actor.isActive || actor.role !== "admin") {
        throw new Error("Only an active Admin can grant Admin permission");
      }

      // Find the target Member Account
      const target = await Account.findById(targetAccountId)
        .session(session);

      if (!target || !target.isActive) {
        throw new Error("Target account not found or inactive");
      }

      if (target.role !== "member") {
        throw new Error("Only a Member can be promoted to Admin");
      }

      if (!target.user) {
        throw new Error("Target account has no linked Member profile");
      }

      // Only active Members can become Admin
      const user = await User.findById(target.user).session(session);

      if (!user || user.status !== "active") {
        throw new Error("Only an active Member can become Admin");
      }

      // Expire previous pending Admin actions for this target.
      // A new role change invalidates older recovery opportunities.
      const pendingActions = await AdminAction.find({
        target: target._id,
        status: "pending"
      }).session(session);

      for (const pendingAction of pendingActions) {
        pendingAction.status = "expired";
        await pendingAction.save({ session });
      }

      const previousRole = target.role;
      const previousBlocks = [...target.managedBlocks];

      // Update Account Role
      target.role = "admin";
      target.managedBlocks = [];

      await target.save({ session });

      // Record the Admin Action
      const [action] = await AdminAction.create(
        [
          {
            actionType: "admin_granted",
            actor: actor._id,
            target: target._id,
            roleBeforeChange: previousRole,
            roleAfterChange: "admin",
            blocksBeforeChange: previousBlocks,
            status: "pending",
            expiresAt: createRecoveryDeadline()
          }
        ],
        { session }
      );

      result = {
        success: true,
        message: "Admin permission granted successfully",
        actionId: action._id,
        recoveryDeadline: action.expiresAt
      };
    });

    return result;

  } finally {
    await session.endSession();
  }
};

// Admin voluntarily gives up their own Admin permission
export const selfDemoteAdmin = async (adminId) => {
  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {

      // Find the Admin requesting self-demotion
      const admin = await Account.findById(adminId).session(session);

      if (!admin || !admin.isActive || admin.role !== "admin") {
        throw new Error("Only an active Admin can demote themselves");
      }

      // A demoted Admin must have an active Member profile
      if (!admin.user) {
        throw new Error("Admin has no linked Member profile and cannot become a Member");
      }

      const linkedUser = await User.findById(admin.user).session(session);

      if (!linkedUser || linkedUser.status !== "active") {
        throw new Error("Admin must have an active Member profile to demote themselves");
      }

      // Protect the last active Admin
      const activeAdminCount = await Account.countDocuments({
        role: "admin",
        isActive: true
      }).session(session);

      if (activeAdminCount <= 1) {
        throw new Error("The last active Admin cannot demote themselves");
      }

      const previousRole = admin.role;
      const previousBlocks = [...admin.managedBlocks];

      // Change Admin to Member
      admin.role = "member";
      admin.managedBlocks = [];

      await admin.save({ session });

      // Record the self-demotion for seven-day recovery
      const [action] = await AdminAction.create(
        [
          {
            actionType: "self_demoted",
            actor: admin._id,
            target: admin._id,
            roleBeforeChange: previousRole,
            roleAfterChange: "member",
            blocksBeforeChange: previousBlocks,
            status: "pending",
            expiresAt: createRecoveryDeadline()
          }
        ],
        { session }
      );

      result = {
        success: true,
        message: "Admin permission surrendered successfully",
        actionId: action._id,
        recoveryDeadline: action.expiresAt
      };
    });

    return result;

  } finally {
    await session.endSession();
  }
};

// Recover an Admin action within the seven-day recovery window
export const recoverAdminAction = async ({
  actorId,
  actionId
}) => {
  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {

      // Find the requested Admin Action
      const action = await AdminAction.findById(actionId)
        .session(session);

      if (!action) {
        throw new Error("Admin action not found");
      }

      // Only the original actor can recover their action
      if (String(action.actor) !== String(actorId)) {
        throw new Error("You are not authorized to recover this action");
      }

      if (action.status !== "pending") {
        throw new Error("This action is no longer recoverable");
      }

      // Expire the action if the deadline has passed
      if (Date.now() >= action.expiresAt.getTime()) {
        action.status = "expired";

        await action.save({ session });

        result = {
          success: false,
          message: "The seven-day recovery period has expired"
        };

        return;
      }

      // Find the affected Account
      const target = await Account.findById(action.target)
        .session(session);

      if (!target || !target.isActive) {
        throw new Error("Target account not found or inactive");
      }

      // Verify the linked Member profile
      if (!target.user) {
        throw new Error("Target account has no linked Member profile");
      }

      const user = await User.findById(target.user).session(session);

      if (!user || user.status !== "active") {
        throw new Error("An active Member profile is required for recovery");
      }

      // Recover an Admin promotion
      if (action.actionType === "admin_granted") {

        const actor = await Account.findById(actorId).session(session);

        if (!actor || !actor.isActive) {
          throw new Error("The original actor account must be active");
        }

        if (target.role !== "admin") {
          throw new Error("Target account is no longer an Admin");
        }
        
        // Prevent removing the last active Admin
        const activeAdminCount = await Account.countDocuments({
          role: "admin",
          isActive: true
        }).session(session);

        if (activeAdminCount <= 1) {
          throw new Error("Cannot reverse this promotion because it would remove the last active Admin");
        }

        if (action.roleBeforeChange !== "member") {
          throw new Error("Invalid previous role for Admin promotion");
        }

      }

      // Recover a voluntary self-demotion
      else if (action.actionType === "self_demoted") {

        if (String(action.actor) !== String(action.target)) {
          throw new Error("Invalid self-demotion action");
        }

        if (target.role !== "member") {
          throw new Error("Target account is no longer a Member");
        }

        if (action.roleBeforeChange !== "admin") {
          throw new Error("Invalid previous role for self-demotion");
        }

      }

      else {
        throw new Error("Unsupported Admin action type");
      }

      // Restore the previous role and block permissions
      target.role = action.roleBeforeChange;
      target.managedBlocks = [...action.blocksBeforeChange];

      await target.save({ session });

      // Mark the recovery as completed
      action.status = "reverted";
      action.revertedAt = new Date();

      await action.save({ session });

      result = {
        success: true,
        message: "Admin action recovered successfully",
        restoredRole: target.role,
        actionId: action._id,
        revertedAt: action.revertedAt
      };

    });

    return result;

  } finally {
    await session.endSession();
  }
};

// Allocate the next SH-#### Member ID from ALL existing Users, including demo
// and inactive members. The unique index on User.memberId is the final guard;
// callers retry a fresh transaction if a concurrent request wins the same ID.
const generateNextMemberId = async (session) => {
  const users = await User.find({
    memberId: { $regex: /^SH-\d+$/ }
  })
    .select("memberId")
    .session(session)
    .lean();

  const highest = users.reduce((maximum, user) => {
    const match = MEMBER_ID_PATTERN.exec(user.memberId);
    const value = match ? Number(match[1]) : 0;
    return Number.isFinite(value) ? Math.max(maximum, value) : maximum;
  }, 1000);

  return `SH-${String(highest + 1).padStart(4, "0")}`;
};

const isMemberIdCollision = (error) =>
  error?.code === "MEMBER_ID_COLLISION" ||
  (error?.code === 11000 &&
    Boolean(error.keyPattern?.memberId || error.keyValue?.memberId));

// Create a new real Member and Account
export const createMember = async ({
  actorId,
  memberData,
  accountData
}) => {
  const {
    memberId,
    name,
    phone = "",
    parentPhone = "",
    fatherName = "",
    fatherPhone = "",
    motherName = "",
    motherPhone = "",
    additionalParentPhone = "",
    bloodGroup = "",
    block,
    room,
    monthlyRent,
    joinedAt
  } = memberData || {};

  const { loginId, password } = accountData || {};

  // An explicit memberId is still accepted for compatibility. The Admin Add
  // Member form omits it, so the backend generates the next SH-#### value.
  const hasRequestedMemberId =
    memberId !== undefined && memberId !== null && String(memberId).trim() !== "";
  const normalizedRequestedMemberId =
    hasRequestedMemberId && typeof memberId === "string" ? memberId.trim() : "";

  // Validate required fields
  if (
    (hasRequestedMemberId && !normalizedRequestedMemberId) ||
    typeof name !== "string" || !name.trim() ||
    typeof block !== "string" || !["A", "B"].includes(block) ||
    typeof room !== "string" || !room.trim() ||
    typeof monthlyRent !== "number" ||
    !Number.isFinite(monthlyRent) ||
    monthlyRent < 0 ||
    !joinedAt ||
    typeof loginId !== "string" || !loginId.trim() ||
    typeof password !== "string" || password.length < 8
  ) {
    throw new Error("Invalid or incomplete Member information");
  }

  if (
    typeof phone !== "string" ||
    typeof parentPhone !== "string" ||
    typeof fatherName !== "string" ||
    typeof fatherPhone !== "string" ||
    typeof motherName !== "string" ||
    typeof motherPhone !== "string" ||
    typeof additionalParentPhone !== "string"
  ) {
    throw new Error("Phone and parent information must be text");
  }

  if (!BLOOD_GROUPS.includes(bloodGroup)) {
    throw new Error("Invalid blood group");
  }

  const parsedJoinDate = new Date(joinedAt);

  if (Number.isNaN(parsedJoinDate.getTime())) {
    throw new Error("Invalid Member joining date");
  }

  const normalizedLoginId = loginId.trim().toLowerCase();

  // Hash password before starting the transaction
  const passwordHash = await hashPassword(password);

  for (let attempt = 0; attempt < MAX_MEMBER_ID_ATTEMPTS; attempt += 1) {
    const session = await mongoose.startSession();
    let result;

    try {
      await session.withTransaction(async () => {

        // Verify the requesting Admin
        const actor = await Account.findById(actorId).session(session);

        if (!actor || !actor.isActive || actor.role !== "admin") {
          throw new Error("Only an active Admin can create a Member");
        }

        const memberIdToUse =
          normalizedRequestedMemberId || await generateNextMemberId(session);

        // Check Member ID uniqueness across real, demo, active and inactive Users.
        const existingMember = await User.findOne({
          memberId: memberIdToUse
        }).session(session);

        if (existingMember) {
          if (normalizedRequestedMemberId) {
            throw new Error("This Member ID is already in use");
          }

          const collision = new Error("Generated Member ID collision");
          collision.code = "MEMBER_ID_COLLISION";
          throw collision;
        }

        // Check Login ID uniqueness
        const existingAccount = await Account.findOne({
          loginId: normalizedLoginId
        }).session(session);

        if (existingAccount) {
          throw new Error("This Login ID is already in use");
        }

        // Create Member Profile
        const [user] = await User.create(
          [
            {
              memberId: memberIdToUse,
              name: name.trim(),
              phone: phone.trim(),
              parentPhone: parentPhone.trim(),
              fatherName: fatherName.trim(),
              fatherPhone: fatherPhone.trim(),
              motherName: motherName.trim(),
              motherPhone: motherPhone.trim(),
              additionalParentPhone: additionalParentPhone.trim(),
              bloodGroup,
              block,
              room: room.trim(),
              monthlyRent,
              joinedAt: parsedJoinDate,
              status: "active",
              isDemo: false
            }
          ],
          { session }
        );

        // Create linked Member Account
        const [account] = await Account.create(
          [
            {
              loginId: normalizedLoginId,
              passwordHash,
              user: user._id,
              role: "member",
              managedBlocks: [],
              mustChangePassword: true,
              isActive: true,
              isDemo: false
            }
          ],
          { session }
        );

        result = {
          success: true,
          message: "Member created successfully",
          member: {
            accountId: account._id,
            userId: user._id,
            memberId: user.memberId,
            loginId: account.loginId,
            name: user.name,
            fatherName: user.fatherName,
            fatherPhone: user.fatherPhone,
            motherName: user.motherName,
            motherPhone: user.motherPhone,
            additionalParentPhone: user.additionalParentPhone,
            bloodGroup: user.bloodGroup,
            block: user.block,
            room: user.room,
            role: account.role,
            isDemo: user.isDemo
          }
        };
      });

      return result;

    } catch (error) {
      if (
        !normalizedRequestedMemberId &&
        isMemberIdCollision(error) &&
        attempt < MAX_MEMBER_ID_ATTEMPTS - 1
      ) {
        continue;
      }

      if (normalizedRequestedMemberId && isMemberIdCollision(error)) {
        throw new Error("This Member ID is already in use");
      }

      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new Error("Unable to allocate a unique Member ID. Please retry.");
};


const toSafeAccount = (account) => {
  if (!account) return null;
  return {
    loginId: account.loginId || "",
    role: account.role || "member",
    managedBlocks: Array.isArray(account.managedBlocks) ? account.managedBlocks : [],
    mustChangePassword: Boolean(account.mustChangePassword),
    isActive: Boolean(account.isActive),
    isDemo: Boolean(account.isDemo),
  };
};

const toSafeMember = (user, account) => ({
  accountId: account?._id ? String(account._id) : "",
  memberId: user.memberId || "",
  name: user.name || "",
  phone: user.phone || "",
  parentPhone: user.parentPhone || "",
  fatherName: user.fatherName || "",
  fatherPhone: user.fatherPhone || "",
  motherName: user.motherName || "",
  motherPhone: user.motherPhone || "",
  additionalParentPhone: user.additionalParentPhone || "",
  bloodGroup: user.bloodGroup || "",
  block: user.block || "",
  room: user.room || "",
  monthlyRent: typeof user.monthlyRent === "number" ? user.monthlyRent : null,
  joinedAt: user.joinedAt || null,
  leftAt: user.leftAt || null,
  status: user.status || "",
  isDemo: Boolean(user.isDemo),
  // Resolve stored repo-relative paths (and keep legacy/full URLs) for display.
  profileImage: resolveStoredImagePath(user.profileImage || "", user.updatedAt?.toISOString?.() || ""),
  coverImage: resolveStoredImagePath(user.coverImage || "", user.updatedAt?.toISOString?.() || ""),
  account: toSafeAccount(account),
});

const classifyMember = ({ user, account }) => {
  const status = user?.status || "";
  const role = account?.role || "member";
  const isActiveAccount = Boolean(account?.isActive);
  if (status === "ex_member") return "ex-members";
  if (isActiveAccount && role === "admin") return "administrators";
  if (isActiveAccount && role === "manager") return "managers";
  if (user?.block === "A") return "block-a";
  if (user?.block === "B") return "block-b";
  return "block-a";
};

export const getMemberDirectory = async () => {
  const users = await User.find({ isDemo: { $ne: true } })
    .select("memberId name phone parentPhone fatherName fatherPhone motherName motherPhone additionalParentPhone bloodGroup block room monthlyRent joinedAt leftAt status profileImage coverImage isDemo createdAt")
    .sort({ status: 1, block: 1, room: 1, name: 1, createdAt: -1 })
    .lean();

  const userIds = users.map((u) => u._id);
  const accounts = await Account.find({ user: { $in: userIds }, isDemo: { $ne: true } })
    .select("loginId role managedBlocks mustChangePassword isActive isDemo user")
    .lean();
  const accountMap = new Map(accounts.map((a) => [String(a.user), a]));

  const groups = {
    administrators: [],
    managers: [],
    "block-a": [],
    "block-b": [],
    "ex-members": [],
  };

  for (const user of users) {
    const account = accountMap.get(String(user._id));
    const item = toSafeMember(user, account);
    groups[classifyMember({ user, account })].push(item);
  }

  const total = Object.values(groups).reduce((sum, arr) => sum + arr.length, 0);
  return { success: true, total, groups };
};

export const getMemberByAccountId = async (accountId) => {
  if (!mongoose.isValidObjectId(accountId)) {
    throw new Error("Invalid member account");
  }
  const account = await Account.findOne({ _id: accountId, isDemo: { $ne: true } })
    .select("loginId role managedBlocks mustChangePassword isActive isDemo user")
    .lean();
  if (!account || !account.user) {
    throw new Error("Member not found");
  }
  const user = await User.findOne({ _id: account.user, isDemo: { $ne: true } })
    .select("memberId name phone parentPhone fatherName fatherPhone motherName motherPhone additionalParentPhone bloodGroup block room monthlyRent joinedAt leftAt status profileImage coverImage isDemo updatedAt")
    .lean();
  if (!user) {
    throw new Error("Member not found");
  }
  return { success: true, member: toSafeMember(user, account) };
};

export const updateMemberProfileByAccountId = async ({ accountId, updates = {} }) => {
  if (!mongoose.isValidObjectId(accountId)) {
    throw new Error("Invalid member account");
  }

  // Explicitly reject immutable/unsafe fields.
  if ("memberId" in updates || "loginId" in updates || "passwordHash" in updates || "password" in updates || "role" in updates || "managedBlocks" in updates) {
    throw new Error("This field cannot be changed from this form");
  }

  const account = await Account.findOne({ _id: accountId, isDemo: { $ne: true } }).populate("user");
  if (!account || !account.user) {
    throw new Error("Member not found");
  }
  const user = account.user;

  const setString = (key, max = 120) => {
    if (!(key in updates)) return;
    const value = updates[key];
    if (typeof value !== "string") throw new Error(`Invalid ${key}`);
    user[key] = value.trim().slice(0, max);
  };

  setString("name", 120);
  setString("phone", 40);
  setString("parentPhone", 40);
  setString("fatherName", 120);
  setString("fatherPhone", 40);
  setString("motherName", 120);
  setString("motherPhone", 40);
  setString("additionalParentPhone", 40);
  setString("room", 40);

  if ("bloodGroup" in updates) {
    if (!BLOOD_GROUPS.includes(updates.bloodGroup)) throw new Error("Invalid blood group");
    user.bloodGroup = updates.bloodGroup;
  }
  if ("block" in updates) {
    if (!["A", "B"].includes(updates.block)) throw new Error("Invalid block");
    user.block = updates.block;
  }
  if ("monthlyRent" in updates) {
    const rent = Number(updates.monthlyRent);
    if (!Number.isFinite(rent) || rent < 0) throw new Error("Invalid monthly rent");
    user.monthlyRent = rent;
  }
  if ("joinedAt" in updates) {
    if (!updates.joinedAt) {
      // keep existing required value
    } else {
      const d = new Date(updates.joinedAt);
      if (Number.isNaN(d.getTime())) throw new Error("Invalid joining date");
      user.joinedAt = d;
    }
  }
  if ("status" in updates) {
    if (!ALLOWED_MEMBER_STATUSES.includes(updates.status)) throw new Error("Invalid member status");
    user.status = updates.status;
    if (updates.status === "ex_member" && !user.leftAt) user.leftAt = new Date();
    if (updates.status === "active") user.leftAt = null;
  }

  if (!user.name || !user.block || !user.room || !user.joinedAt) {
    throw new Error("Name, block, room, and joining date are required");
  }

  await user.save();
  const freshAccount = await Account.findById(account._id)
    .select("loginId role managedBlocks mustChangePassword isActive isDemo user")
    .lean();
  const freshUser = await User.findById(user._id)
    .select("memberId name phone parentPhone fatherName fatherPhone motherName motherPhone additionalParentPhone bloodGroup block room monthlyRent joinedAt leftAt status profileImage coverImage isDemo updatedAt")
    .lean();

  return { success: true, message: "Member profile updated successfully", member: toSafeMember(freshUser, freshAccount) };
};
