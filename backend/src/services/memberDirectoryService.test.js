import assert from "node:assert/strict";
import test from "node:test";

import {
  getActiveMemberDetails,
  getActiveMemberDirectory,
} from "./memberDirectoryService.js";

const activeMember = {
  role: "member",
  isDemo: false,
  user: { status: "active" },
};

const query = (value) => ({
  select(fields) {
    assert.equal(fields, "memberId name block room profileImage status isDemo updatedAt");
    return this;
  },
  sort(order) {
    assert.deepEqual(order, { block: 1, room: 1, name: 1 });
    return this;
  },
  lean: async () => value,
});

test("member directory returns active members in their own block only", async () => {
  const result = await getActiveMemberDirectory({
    account: activeMember,
    UserModel: {
      find(filter) {
        assert.deepEqual(filter, {
          status: "active",
          block: { $in: ["A", "B"] },
          isDemo: false,
        });
        return query([
          { memberId: "A-1", name: "Member A", block: "A", room: "1" },
          { memberId: "B-1", name: "Member B", block: "B", room: "2" },
          { memberId: "X-1", name: "Invalid Block", block: "X", room: "3" },
        ]);
      },
    },
  });

  assert.deepEqual(result.blocks.map(({ block, members }) => [
    block,
    members.map((member) => member.memberId),
  ]), [
    ["A", ["A-1"]],
    ["B", ["B-1"]],
  ]);
});

test("member directory keeps demo accounts isolated", async () => {
  await getActiveMemberDirectory({
    account: { ...activeMember, isDemo: true },
    UserModel: {
      find(filter) {
        assert.equal(filter.isDemo, true);
        return query([]);
      },
    },
  });
});

test("shared directory supports member, manager, and admin roles", async () => {
  for (const account of [
    { ...activeMember, role: "manager" },
    { role: "admin", isDemo: false, user: null },
  ]) {
    const result = await getActiveMemberDirectory({
      account,
      UserModel: { find: () => query([]) },
    });
    assert.deepEqual(result.blockOrder, ["A", "B"]);
  }
});

test("shared directory rejects unrelated roles and inactive member profiles", async () => {
  await assert.rejects(
    getActiveMemberDirectory({
      account: { ...activeMember, role: "guest" },
      UserModel: { find: () => { throw new Error("Should not query"); } },
    }),
    { statusCode: 403 },
  );
  await assert.rejects(
    getActiveMemberDirectory({
      account: { ...activeMember, role: "manager", user: { status: "ex_member" } },
      UserModel: { find: () => { throw new Error("Should not query"); } },
    }),
    { statusCode: 403 },
  );
  await assert.rejects(
    getActiveMemberDirectory({
      account: { ...activeMember, user: { status: "ex_member" } },
      UserModel: { find: () => { throw new Error("Should not query"); } },
    }),
    { statusCode: 403 },
  );
});

test("member details include only directory-safe profile fields", async () => {
  const result = await getActiveMemberDetails({
    account: activeMember,
    memberId: "A-1",
    UserModel: {
      findOne(filter) {
        assert.deepEqual(filter, {
          memberId: "A-1",
          status: "active",
          block: { $in: ["A", "B"] },
          isDemo: false,
        });
        return {
          select(fields) {
            assert.equal(fields, "memberId name block room profileImage joinedAt status isDemo updatedAt");
            return this;
          },
          lean: async () => ({
            memberId: "A-1",
            name: "Member A",
            block: "A",
            room: "1",
            joinedAt: "2026-01-01T00:00:00.000Z",
            fatherName: "Must not be returned",
            motherPhone: "Must not be returned",
          }),
        };
      },
    },
  });

  assert.deepEqual(result.member, {
    memberId: "A-1",
    name: "Member A",
    block: "A",
    room: "1",
    joinedAt: "2026-01-01T00:00:00.000Z",
    profileImage: "",
  });
});

test("member details are limited to active members in the same demo scope", async () => {
  await assert.rejects(
    getActiveMemberDetails({
      account: activeMember,
      memberId: "inactive",
      UserModel: {
        findOne(filter) {
          assert.equal(filter.status, "active");
          assert.equal(filter.isDemo, false);
          return {
            select() { return this; },
            lean: async () => null,
          };
        },
      },
    }),
    { statusCode: 404 },
  );
});
