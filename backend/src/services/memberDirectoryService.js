import User from "../models/User.js";
import { resolveStoredImagePath } from "../utils/profileImage.js";

const BLOCKS = ["A", "B"];
const DIRECTORY_FIELDS = "memberId name block room profileImage status isDemo updatedAt";
const DETAIL_FIELDS = "memberId name block room profileImage joinedAt status isDemo updatedAt";

const directoryError = (message) => {
  const error = new Error(message);
  error.statusCode = 403;
  return error;
};

const requireMemberAccount = (account) => {
  if (account?.role !== "member") {
    throw directoryError("Member account required.");
  }
  if (!account.user || account.user.status !== "active") {
    throw directoryError("Active member profile required.");
  }
};

export const getActiveMemberDirectory = async ({ account, UserModel = User }) => {
  requireMemberAccount(account);

  const users = await UserModel.find({
    status: "active",
    block: { $in: BLOCKS },
    isDemo: Boolean(account.isDemo),
  })
    .select(DIRECTORY_FIELDS)
    .sort({ block: 1, room: 1, name: 1 })
    .lean();

  const membersByBlock = new Map(BLOCKS.map((block) => [block, []]));
  for (const user of users) {
    if (!membersByBlock.has(user.block)) continue;
    membersByBlock.get(user.block).push({
      memberId: user.memberId || "",
      name: user.name || "",
      block: user.block,
      room: user.room || "",
      profileImage: resolveStoredImagePath(
        user.profileImage || "",
        user.updatedAt?.toISOString?.() || "",
      ),
    });
  }

  return {
    success: true,
    blockOrder: BLOCKS,
    blocks: BLOCKS.map((block) => ({
      block,
      members: membersByBlock.get(block),
    })),
  };
};

export const getActiveMemberDetails = async ({
  account,
  memberId,
  UserModel = User,
}) => {
  requireMemberAccount(account);
  const user = await UserModel.findOne({
    memberId,
    status: "active",
    block: { $in: BLOCKS },
    isDemo: Boolean(account.isDemo),
  })
    .select(DETAIL_FIELDS)
    .lean();

  if (!user) {
    const error = new Error("Active member not found.");
    error.statusCode = 404;
    throw error;
  }

  return {
    success: true,
    member: {
      memberId: user.memberId || "",
      name: user.name || "",
      block: user.block,
      room: user.room || "",
      joinedAt: user.joinedAt || null,
      profileImage: resolveStoredImagePath(
        user.profileImage || "",
        user.updatedAt?.toISOString?.() || "",
      ),
    },
  };
};
