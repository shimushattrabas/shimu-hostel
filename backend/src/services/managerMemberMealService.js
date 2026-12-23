import mongoose from "mongoose";
import Account from "../models/Account.js";
import User from "../models/User.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";
import { hasManagerAccess } from "../utils/managerAccess.js";

const BLOCKS = ["A", "B"];
const PROFILE_FIELDS = "memberId name phone parentPhone fatherName fatherPhone motherName motherPhone additionalParentPhone bloodGroup block room monthlyRent joinedAt leftAt status profileImage coverImage isDemo updatedAt";

const managerMemberError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const getManagerAuthorizedBlocks = (account) => {
  const hasResponsibility = hasManagerAccess(account) ||
    (account?.role === "admin" && Boolean(account.hasManagerResponsibilities || account.managedBlocks?.length));
  if (!hasResponsibility) {
    throw managerMemberError("Manager responsibility required.", 403);
  }

  const managedBlocks = (account.managedBlocks || []).filter((block) => BLOCKS.includes(block));
  const assignmentBlock = BLOCKS.includes(account.managerAssignmentBlock)
    ? account.managerAssignmentBlock
    : null;

  if (account.role === "admin") {
    return BLOCKS.filter((block) => managedBlocks.includes(block) || block === assignmentBlock);
  }
  if (assignmentBlock) return [assignmentBlock];
  if (managedBlocks.length) return BLOCKS.filter((block) => managedBlocks.includes(block));
  return BLOCKS.includes(account.user?.block) ? [account.user.block] : [];
};

const getPreferredBlock = (account, authorizedBlocks) => (
  authorizedBlocks.includes(account.managerAssignmentBlock)
    ? account.managerAssignmentBlock
    : authorizedBlocks.find((block) => block === account.managedBlocks?.[0]) ||
      (authorizedBlocks.includes(account.user?.block) ? account.user.block : authorizedBlocks[0]) ||
      (BLOCKS.includes(account.user?.block) ? account.user.block : "A")
);

const toProfileMember = (user, account) => ({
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
  profileImage: resolveStoredImagePath(
    user.profileImage || "",
    user.updatedAt?.toISOString?.() || ""
  ),
  coverImage: resolveStoredImagePath(
    user.coverImage || "",
    user.updatedAt?.toISOString?.() || ""
  ),
  account: account
    ? {
      loginId: account.loginId || "",
      role: account.role || "member",
      isActive: Boolean(account.isActive),
    }
    : null,
});

const getScopedUser = async ({
  account,
  memberId,
  UserModel = User,
}) => {
  const authorizedBlocks = getManagerAuthorizedBlocks(account);
  if (!authorizedBlocks.length) {
    throw managerMemberError("An assigned manager block could not be determined.", 403);
  }
  if (!mongoose.isObjectIdOrHexString(memberId)) {
    throw managerMemberError("Active member not found.", 404);
  }
  const user = await UserModel.findOne({
    _id: memberId,
    status: "active",
    block: { $in: authorizedBlocks },
    isDemo: Boolean(account.isDemo),
  }).select(PROFILE_FIELDS);
  if (!user) throw managerMemberError("Active member not found in your assigned block.", 404);
  return user;
};

export const getManagerMemberDirectory = async ({
  account,
  UserModel = User,
  AccountModel = Account,
}) => {
  const authorizedBlocks = getManagerAuthorizedBlocks(account);
  const users = await UserModel.find({
    status: "active",
    block: { $in: BLOCKS },
    isDemo: Boolean(account.isDemo),
  }).select(PROFILE_FIELDS).sort({ block: 1, room: 1, name: 1 }).lean();
  const userIds = users.map((user) => user._id);
  const accounts = userIds.length
    ? await AccountModel.find({
      user: { $in: userIds },
      isDemo: Boolean(account.isDemo),
    }).select("loginId role isActive user").lean()
    : [];
  const accountByUserId = new Map(accounts.map((linkedAccount) => [
    String(linkedAccount.user),
    linkedAccount,
  ]));
  const membersByBlock = new Map(BLOCKS.map((block) => [block, []]));
  for (const user of users) {
    membersByBlock.get(user.block)?.push({
      memberKey: String(user._id),
      ...toProfileMember(user, accountByUserId.get(String(user._id))),
    });
  }

  const preferredBlock = getPreferredBlock(account, authorizedBlocks);
  const blockOrder = [
    preferredBlock,
    ...BLOCKS.filter((block) => block !== preferredBlock),
  ];
  return {
    success: true,
    blockOrder,
    authorizedBlocks,
    blocks: blockOrder.map((block) => ({
      block,
      members: membersByBlock.get(block) || [],
    })),
  };
};

export const getManagerMemberProfile = async ({
  account,
  memberId,
  UserModel = User,
  AccountModel = Account,
}) => {
  getManagerAuthorizedBlocks(account);
  if (!mongoose.isObjectIdOrHexString(memberId)) {
    throw managerMemberError("Active member not found.", 404);
  }
  const user = await UserModel.findOne({
    _id: memberId,
    status: "active",
    block: { $in: BLOCKS },
    isDemo: Boolean(account.isDemo),
  }).select(PROFILE_FIELDS).lean();
  if (!user) throw managerMemberError("Active member not found.", 404);
  const linkedAccount = await AccountModel.findOne({
    user: user._id,
    isDemo: Boolean(account.isDemo),
  }).select("loginId role isActive").lean();
  return {
    success: true,
    member: toProfileMember(user, linkedAccount),
  };
};

export const getManagerMemberMealAccount = async ({
  account,
  memberId,
  UserModel = User,
}) => {
  const user = await getScopedUser({ account, memberId, UserModel });
  return {
    user,
    isDemo: Boolean(account.isDemo),
  };
};
