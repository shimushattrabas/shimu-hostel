import assert from "node:assert/strict";
import test from "node:test";

import {
  createManagerAssignment,
  replaceManagerAssignment,
} from "./managerAssignmentService.js";

const ACCOUNT_A = "00000000000000000000000a";
const ACCOUNT_B = "00000000000000000000000b";
const ACCOUNT_C = "00000000000000000000000c";
const ADMIN_ID = "000000000000000000000001";
const NOW = new Date("2026-12-21T10:00:00.000Z");

const matches = (record, filter) => Object.entries(filter).every(([key, value]) => {
  if (key === "_id") {
    if (value?.$nin) return !value.$nin.some((id) => String(id) === String(record._id));
    if (value?.$ne) return String(record._id) !== String(value.$ne);
    return String(record._id) === String(value);
  }
  if (key === "account") return String(record.account) === String(value);
  if (key === "role") {
    return value?.$in ? value.$in.includes(record.role) : record.role === value;
  }
  if (key === "isDemo") {
    return value?.$ne !== undefined ? record.isDemo !== value.$ne : record.isDemo === value;
  }
  if (key === "settledAt") return value === null ? record.settledAt == null : record.settledAt === value;
  if (key === "startMonth" && value && typeof value === "object") {
    if (value.$lt && !(record.startMonth < value.$lt)) return false;
    if (value.$lte && !(record.startMonth <= value.$lte)) return false;
    return true;
  }
  return record[key] === value;
});

const makeQuery = (getValue) => ({
  select() { return this; },
  populate() { return this; },
  session() { return this; },
  sort() { return this; },
  async lean() { return getValue(); },
  then(resolve, reject) { return Promise.resolve(getValue()).then(resolve, reject); },
});

const makeExistsQuery = (getValue) => ({
  session() { return this; },
  then(resolve, reject) { return Promise.resolve(getValue()).then(resolve, reject); },
});

const makeModels = () => {
  const makeAccount = (id, block, name) => ({
    _id: id,
    role: "member",
    isActive: true,
    isDemo: false,
    user: { block, status: "active", name },
    async save() {},
  });
  const accounts = [
    makeAccount(ACCOUNT_A, "A", "Manager A"),
    makeAccount(ACCOUNT_B, "B", "Manager B"),
    makeAccount(ACCOUNT_C, "A", "Manager C"),
  ];
  const assignments = [];
  let nextId = 100;
  const AccountModel = {
    findOne(filter) {
      return makeQuery(() => accounts.find((account) => matches(account, filter)) || null);
    },
    find(filter) {
      return makeQuery(() => accounts.filter((account) => matches(account, filter)));
    },
  };
  const AssignmentModel = {
    distinct: async () => [...new Set(assignments.map((item) => item.account))],
    exists(filter) {
      return makeExistsQuery(() => assignments.some((item) => matches(item, filter)) || null);
    },
    findOne(filter) {
      return makeQuery(() => assignments.find((item) => matches(item, filter)) || null);
    },
    findOneAndUpdate(filter, update) {
      return makeQuery(() => {
        const assignment = assignments.find((item) => matches(item, filter));
        if (assignment) Object.assign(assignment, update.$set);
        return assignment || null;
      });
    },
    async create(docs) {
      const created = docs.map((doc) => ({
        _id: String(nextId++).padStart(24, "0"),
        settledAt: null,
        ...doc,
      }));
      assignments.push(...created);
      return created;
    },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  return { accounts, assignments, AccountModel, AssignmentModel, startSession };
};

const withModels = (models) => ({
  AccountModel: models.AccountModel,
  AssignmentModel: models.AssignmentModel,
  startSession: models.startSession,
});

test("creates separate Block A and Block B assignments for the same month", async () => {
  const models = makeModels();
  const dependencies = withModels(models);
  const blockA = await createManagerAssignment({
    ...dependencies,
    accountId: ACCOUNT_A,
    startMonth: "2026-12",
    block: "A",
    createdBy: ADMIN_ID,
    now: NOW,
  });
  const blockB = await createManagerAssignment({
    ...dependencies,
    accountId: ACCOUNT_B,
    startMonth: "2026-12",
    block: "B",
    createdBy: ADMIN_ID,
    now: NOW,
  });

  assert.equal(blockA.assignment.status, "active");
  assert.equal(blockB.assignment.status, "active");
  assert.deepEqual(
    models.assignments.map(({ startMonth, block }) => ({ startMonth, block })),
    [
      { startMonth: "2026-12", block: "A" },
      { startMonth: "2026-12", block: "B" },
    ]
  );
});

test("rejects a duplicate block-month slot and a manager already assigned to another block", async () => {
  const models = makeModels();
  const dependencies = withModels(models);
  await createManagerAssignment({
    ...dependencies,
    accountId: ACCOUNT_A,
    startMonth: "2026-12",
    block: "A",
    createdBy: ADMIN_ID,
    now: NOW,
  });

  await assert.rejects(
    createManagerAssignment({
      ...dependencies,
      accountId: ACCOUNT_C,
      startMonth: "2026-12",
      block: "A",
      createdBy: ADMIN_ID,
      now: NOW,
    }),
    { statusCode: 409 }
  );
  await assert.rejects(
    createManagerAssignment({
      ...dependencies,
      accountId: ACCOUNT_A,
      startMonth: "2026-12",
      block: "B",
      createdBy: ADMIN_ID,
      now: NOW,
    }),
    { statusCode: 409 }
  );
});

test("replaces a block assignment without deleting its original history", async () => {
  const models = makeModels();
  const dependencies = withModels(models);
  const created = await createManagerAssignment({
    ...dependencies,
    accountId: ACCOUNT_A,
    startMonth: "2026-12",
    block: "A",
    createdBy: ADMIN_ID,
    now: NOW,
  });
  const replaced = await replaceManagerAssignment({
    ...dependencies,
    assignmentId: created.assignment.assignmentId,
    accountId: ACCOUNT_C,
    replacedBy: ADMIN_ID,
    now: NOW,
  });

  assert.equal(models.assignments.length, 2);
  assert.equal(models.assignments[0].account, ACCOUNT_A);
  assert.equal(models.assignments[0].closureReason, "replaced");
  assert.equal(models.assignments[0].settledBy, ADMIN_ID);
  assert.equal(models.assignments[1].account, ACCOUNT_C);
  assert.equal(models.assignments[1].block, "A");
  assert.equal(models.assignments[1].startMonth, "2026-12");
  assert.equal(replaced.assignment.replacedAssignmentId, created.assignment.assignmentId);
});
