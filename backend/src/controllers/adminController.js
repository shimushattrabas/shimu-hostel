import Account from "../models/Account.js";
import User from "../models/User.js";

import { comparePassword } from "../utils/password.js";

import {
  grantAdminRole,
  createMember,
  getMemberDirectory,
  getMemberByAccountId,
  updateMemberProfileByAccountId,
} from "../services/adminService.js";
import {
  createManagerAssignment,
  getManagerManagementData,
  replaceManagerAssignment,
} from "../services/managerAssignmentService.js";

// Promote an existing Member to Admin
export const promoteMemberToAdmin = async (req, res) => {
  try {
    const { currentPassword } = req.body;
    const { accountId } = req.params;

    if (
      typeof currentPassword !== "string" ||
      !currentPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password is required"
      });
    }

    const admin = await Account.findById(req.account._id)
      .select("+passwordHash");

    if (!admin || !admin.isActive || admin.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Active Admin permission required"
      });
    }

    const passwordIsCorrect = await comparePassword(
      currentPassword,
      admin.passwordHash
    );

    if (!passwordIsCorrect) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect"
      });
    }

    const result = await grantAdminRole({
      actorId: admin._id,
      targetAccountId: accountId
    });

    return res.status(200).json(result);

  } catch (error) {
    console.error("Promote Member Error:", error.message);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to promote Member"
    });
  }
};


// Create a new Member through Admin Dashboard
export const createNewMember = async (req, res) => {
  try {
    const {
      currentPassword,
      memberData,
      accountData
    } = req.body || {};

    if (
      typeof currentPassword !== "string" ||
      !currentPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password is required"
      });
    }

    const admin = await Account.findById(req.account._id)
      .select("+passwordHash");

    if (!admin || !admin.isActive || admin.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Active Admin permission required"
      });
    }

    const passwordIsCorrect = await comparePassword(
      currentPassword,
      admin.passwordHash
    );

    if (!passwordIsCorrect) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect"
      });
    }

    const result = await createMember({
      actorId: admin._id,
      memberData,
      accountData
    });

    return res.status(201).json(result);

  } catch (error) {
    console.error("Create Member Error:", error.message);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to create Member"
    });
  }
};


// Get all real Members for Admin Dashboard
export const getMemberList = async (req, res) => {
  try {
    // Exclude Demo profiles.
    // $ne:true also includes older records where isDemo is missing.
    const users = await User.find({
      isDemo: { $ne: true }
    })
      .select(
        "memberId name block room monthlyRent joinedAt leftAt status"
      )
      .sort({ createdAt: -1 })
      .lean();

    const userIds = users.map(user => user._id);

    // Find linked real Accounts without exposing passwordHash.
    const accounts = await Account.find({
      user: { $in: userIds },
      isDemo: { $ne: true }
    })
      .select("loginId role isActive user")
      .lean();

    const accountMap = new Map(
      accounts.map(account => [
        String(account.user),
        account
      ])
    );

    const members = users.map(user => {
      const account = accountMap.get(String(user._id));

      return {
        memberId: user.memberId,
        name: user.name,
        block: user.block,
        room: user.room,
        monthlyRent: user.monthlyRent,
        joinedAt: user.joinedAt,
        leftAt: user.leftAt,
        status: user.status,

        account: account
          ? {
              loginId: account.loginId,
              role: account.role,
              isActive: account.isActive
            }
          : null
      };
    });

    return res.status(200).json({
      success: true,
      count: members.length,
      members
    });

  } catch (error) {
    console.error("Get Member List Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve Member list"
    });
  }
};


// Search real Members for Admin Dashboard
export const searchMembers = async (req, res) => {
  try {
    const query = req.query.q?.trim();

    if (!query) {
      return res.status(400).json({
        success: false,
        message: "Search query is required"
      });
    }

    const regex = new RegExp(
      query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );

    // Find matching real Member profiles
    const users = await User.find({
      isDemo: { $ne: true },
      $or: [
        { memberId: regex },
        { name: regex },
        { room: regex }
      ]
    })
      .select(
        "memberId name block room monthlyRent joinedAt leftAt status"
      )
      .sort({ createdAt: -1 })
      .lean();

    const userIds = users.map(user => user._id);

    // Find linked Accounts matching the Login ID
    const accounts = await Account.find({
      user: { $in: userIds },
      isDemo: { $ne: true }
    })
      .select("loginId role isActive user")
      .lean();

    const accountMap = new Map(
      accounts.map(account => [
        String(account.user),
        account
      ])
    );

    const members = users
      .map(user => {
        const account = accountMap.get(String(user._id));

        return {
          memberId: user.memberId,
          name: user.name,
          block: user.block,
          room: user.room,
          monthlyRent: user.monthlyRent,
          joinedAt: user.joinedAt,
          leftAt: user.leftAt,
          status: user.status,
          account: account
            ? {
                loginId: account.loginId,
                role: account.role,
                isActive: account.isActive
              }
            : null
        };
      })
      .filter(member =>
        member.account?.loginId
          ? true
          : true
      );

    // Include Login ID matches as well
    const loginMatches = await Account.find({
      loginId: regex,
      isDemo: { $ne: true }
    })
      .select("user")
      .lean();

    const loginMatchIds = loginMatches
      .map(account => String(account.user))
      .filter(Boolean);

    const matchingMembers = new Map(
      members.map(member => [member.memberId, member])
    );

    if (loginMatchIds.length > 0) {
      const additionalUsers = await User.find({
        _id: { $in: loginMatchIds },
        isDemo: { $ne: true }
      })
        .select(
          "memberId name block room monthlyRent joinedAt leftAt status"
        )
        .lean();

      const additionalIds = additionalUsers.map(user => user._id);

      const additionalAccounts = await Account.find({
        user: { $in: additionalIds },
        isDemo: { $ne: true }
      })
        .select("loginId role isActive user")
        .lean();

      const additionalAccountMap = new Map(
        additionalAccounts.map(account => [
          String(account.user),
          account
        ])
      );

      for (const user of additionalUsers) {
        const account = additionalAccountMap.get(String(user._id));

        matchingMembers.set(user.memberId, {
          memberId: user.memberId,
          name: user.name,
          block: user.block,
          room: user.room,
          monthlyRent: user.monthlyRent,
          joinedAt: user.joinedAt,
          leftAt: user.leftAt,
          status: user.status,
          account: account
            ? {
                loginId: account.loginId,
                role: account.role,
                isActive: account.isActive
              }
            : null
        });
      }
    }

    const results = [...matchingMembers.values()];

    return res.status(200).json({
      success: true,
      count: results.length,
      members: results
    });

  } catch (error) {
    console.error("Search Members Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to search Members"
    });
  }
};


export const getMemberDirectoryController = async (req, res) => {
  try {
    const result = await getMemberDirectory();
    return res.status(200).json(result);
  } catch (error) {
    console.error("Get Member Directory Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to retrieve member directory" });
  }
};

export const getMemberDetails = async (req, res) => {
  try {
    const result = await getMemberByAccountId(req.params.accountId);
    return res.status(200).json(result);
  } catch (error) {
    const status = /not found|Invalid member account/i.test(error.message) ? 404 : 400;
    return res.status(status).json({ success: false, message: error.message || "Unable to retrieve member" });
  }
};

export const updateMemberDetails = async (req, res) => {
  try {
    // Never trust accountId/loginId/memberId from body for target identity.
    const updates = req.body?.memberData && typeof req.body.memberData === "object" ? req.body.memberData : (req.body || {});
    const result = await updateMemberProfileByAccountId({
      accountId: req.params.accountId,
      updates,
    });
    return res.status(200).json(result);
  } catch (error) {
    const status = /not found|Invalid member account/i.test(error.message) ? 404 : 400;
    return res.status(status).json({ success: false, message: error.message || "Unable to update member" });
  }
};

export const getManagerManagement = async (req, res) => {
  try {
    const result = await getManagerManagementData();
    return res.status(200).json(result);
  } catch (error) {
    console.error("Get Manager Management Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve manager assignments",
    });
  }
};

export const addManagerAssignment = async (req, res) => {
  try {
    const result = await createManagerAssignment({
      accountId: req.body?.accountId,
      startMonth: req.body?.startMonth,
      block: req.body?.block,
      createdBy: req.account._id,
    });
    return res.status(201).json(result);
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 500) console.error("Create Manager Assignment Error:", error.message);
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to create manager assignment" : error.message,
    });
  }
};

export const replaceManagerAssignmentController = async (req, res) => {
  try {
    const result = await replaceManagerAssignment({
      assignmentId: req.params.assignmentId,
      accountId: req.body?.accountId,
      replacedBy: req.account._id,
    });
    return res.status(200).json(result);
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 500) console.error("Replace Manager Assignment Error:", error.message);
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to replace manager assignment" : error.message,
    });
  }
};
