import assert from "node:assert/strict";
import test from "node:test";

import {
  getManagerMemberDirectory,
  getManagerMemberMealAccount,
} from "./managerMemberMealService.js";

const memberA = {
  _id: "111111111111111111111111",
  memberId: "SH-1",
  name: "A Member",
  block: "A",
  room: "12",
  status: "active",
  isDemo: false,
};
const memberB = {
  _id: "222222222222222222222222",
  memberId: "SH-2",
  name: "B Member",
  block: "B",
  room: "4",
  status: "active",
  isDemo: false,
};

const query = (value) => ({
  select() { return this; },
  sort() { return this; },
  lean: async () => value,
});

const manager = {
  role: "manager",
  managerAssignmentStatus: "active",
  managerAssignmentBlock: "B",
  managedBlocks: [],
  isDemo: false,
  user: { block: "B" },
};

test("manager directory displays both active blocks with the assigned block first", async () => {
  const result = await getManagerMemberDirectory({
    account: manager,
    UserModel: {
      find: (filter) => {
        assert.deepEqual(filter, {
          status: "active",
          block: { $in: ["A", "B"] },
          isDemo: false,
        });
        return query([memberA, memberB]);
      },
    },
    AccountModel: {
      find: () => query([]),
    },
  });

  assert.deepEqual(result.blockOrder, ["B", "A"]);
  assert.deepEqual(result.authorizedBlocks, ["B"]);
  assert.deepEqual(result.blocks.map(({ block, members }) => [block, members.length]), [
    ["B", 1],
    ["A", 1],
  ]);
});

test("manager meal access is scoped to the assigned block and returns the selected member", async () => {
  const result = await getManagerMemberMealAccount({
    account: manager,
    memberId: memberB._id,
    UserModel: {
      findOne: (filter) => {
        assert.deepEqual(filter, {
          _id: memberB._id,
          status: "active",
          block: { $in: ["B"] },
          isDemo: false,
        });
        return {
          select: async () => memberB,
        };
      },
    },
  });

  assert.equal(result.user, memberB);
  assert.equal(result.isDemo, false);
});

test("manager cannot target an active member in another block", async () => {
  await assert.rejects(
    getManagerMemberMealAccount({
      account: manager,
      memberId: memberA._id,
      UserModel: {
        findOne: (filter) => {
          assert.deepEqual(filter.block, { $in: ["B"] });
          return {
            select: async () => null,
          };
        },
      },
    }),
    { statusCode: 404 },
  );
});

test("admin manager responsibilities use the existing active assigned block", async () => {
  const adminManager = {
    role: "admin",
    managerAssignmentStatus: "awaiting_settlement",
    managerAssignmentBlock: "A",
    managedBlocks: [],
    user: null,
    isDemo: false,
  };
  const result = await getManagerMemberMealAccount({
    account: adminManager,
    memberId: memberA._id,
    UserModel: {
      findOne: (filter) => {
        assert.deepEqual(filter.block, { $in: ["A"] });
        return { select: async () => memberA };
      },
    },
  });
  assert.equal(result.user, memberA);
});
