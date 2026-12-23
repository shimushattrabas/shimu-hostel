import assert from "node:assert/strict";
import test from "node:test";

import {
  createManagerRiceContribution,
  createManagerRiceDistribution,
  getManagerRiceDashboard,
  getManagerRiceDistributions,
  getManagerRiceMemberDetail,
} from "./managerRiceService.js";

const MEMBER_A = "00000000000000000000000a";
const MEMBER_B = "00000000000000000000000b";
const CONTRIBUTION_A = "000000000000000000000101";
const DISTRIBUTION_A = "000000000000000000000201";

const makeQuery = (getValue) => {
  let sortFields = null;
  const query = {
    select() { return this; },
    session() { return this; },
    sort(fields) {
      sortFields = fields;
      return this;
    },
    async lean() {
      const value = getValue();
      if (!Array.isArray(value) || !sortFields) return value;
      return [...value].sort((left, right) => {
        for (const [field, direction] of Object.entries(sortFields)) {
          const a = field === "_id" ? String(left[field]) : left[field];
          const b = field === "_id" ? String(right[field]) : right[field];
          if (a === b) continue;
          return (a < b ? -1 : 1) * direction;
        }
        return 0;
      });
    },
  };
  return query;
};

const matchesMember = (member, filter) => (
  member &&
  (!filter._id || String(member._id) === String(filter._id)) &&
  (!filter.status || member.status === filter.status) &&
  (filter.isDemo === undefined || member.isDemo === filter.isDemo) &&
  (!filter.block || (
    typeof filter.block === "string"
      ? filter.block === member.block
      : filter.block.$in.includes(member.block)
  ))
);

const matchesBlock = (record, filter) => {
  if (typeof filter.block === "string") return record.block === filter.block;
  if (filter.block?.$exists === false) return !Object.hasOwn(record, "block");
  return true;
};

const createModels = ({ members = [], contributions = [], distributions = [] } = {}) => {
  const state = {
    members: structuredClone(members),
    contributions: structuredClone(contributions),
    distributions: structuredClone(distributions),
    nextId: 300,
  };
  const UserModel = {
    find(filter) {
      return makeQuery(() => state.members.filter((member) => matchesMember(member, filter)));
    },
    findOne(filter) {
      return makeQuery(() => state.members.find((member) => matchesMember(member, filter)) || null);
    },
    async updateOne(filter) {
      return { matchedCount: state.members.some((member) => matchesMember(member, filter)) ? 1 : 0 };
    },
  };
  const ContributionModel = {
    find(filter) {
      return makeQuery(() => state.contributions.filter((record) => (
        (filter.isDemo === undefined || record.isDemo === filter.isDemo) &&
        matchesBlock(record, filter) &&
        (!filter.member || String(record.member) === String(filter.member))
      )));
    },
    findOne(filter) {
      return makeQuery(() => state.contributions.find((record) => (
        String(record.member) === String(filter.member) &&
        record.isDemo === filter.isDemo &&
        record.idempotencyKey === filter.idempotencyKey &&
        (!filter.block || record.block === filter.block)
      )) || null);
    },
    async create(docs) {
      const created = docs.map((doc) => {
        if (state.contributions.some((record) => (
          String(record.member) === String(doc.member) &&
          record.isDemo === doc.isDemo &&
          record.idempotencyKey === doc.idempotencyKey
        ))) {
          const error = new Error("duplicate key");
          error.code = 11000;
          throw error;
        }
        state.nextId += 1;
        const record = {
          _id: state.nextId.toString(16).padStart(24, "0"),
          createdAt: new Date("2026-12-21T10:00:00.000Z"),
          ...doc,
        };
        state.contributions.push(record);
        return record;
      });
      return created;
    },
  };
  const DistributionModel = {
    find(filter) {
      return makeQuery(() => state.distributions.filter((record) => (
        (filter.isDemo === undefined || record.isDemo === filter.isDemo) &&
        matchesBlock(record, filter)
      )));
    },
    findOne(filter) {
      return makeQuery(() => state.distributions.find((record) => (
        record.isDemo === filter.isDemo &&
        record.idempotencyKey === filter.idempotencyKey &&
        (!filter.block || record.block === filter.block)
      )) || null);
    },
    async create(docs) {
      const created = docs.map((doc) => {
        if (state.distributions.some((record) => (
          record.isDemo === doc.isDemo &&
          record.idempotencyKey === doc.idempotencyKey
        ))) {
          const error = new Error("duplicate key");
          error.code = 11000;
          throw error;
        }
        state.nextId += 1;
        const record = {
          _id: state.nextId.toString(16).padStart(24, "0"),
          createdAt: new Date("2026-12-21T10:00:00.000Z"),
          ...doc,
        };
        state.distributions.push(record);
        return record;
      });
      return created;
    },
  };
  const startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  return { state, UserModel, ContributionModel, DistributionModel, startSession };
};

const member = (id, block, overrides = {}) => ({
  _id: id,
  memberId: `SH-${block}-01`,
  name: `Member ${block}`,
  block,
  room: "01",
  status: "active",
  isDemo: false,
  ...overrides,
});

const manager = {
  _id: "000000000000000000000001",
  role: "manager",
  managerAssignmentStatus: "active",
  isDemo: false,
  managerAssignmentBlock: "A",
  user: { block: "A" },
};

const contribution = (id, memberId, quantity, date, overrides = {}) => ({
  _id: id,
  member: memberId,
  block: memberId === MEMBER_B ? "B" : "A",
  quantity,
  date,
  createdAt: new Date(`${date}T10:00:00.000Z`),
  isDemo: false,
  ...overrides,
});

const distribution = (id, quantity, date, overrides = {}) => ({
  _id: id,
  block: "A",
  quantity,
  date,
  note: "",
  createdAt: new Date(`${date}T10:00:00.000Z`),
  isDemo: false,
  ...overrides,
});

test("rice dashboard totals all contributions and preserves a negative balance", async () => {
  const models = createModels({
    members: [member(MEMBER_A, "A"), member(MEMBER_B, "B")],
    contributions: [
      contribution(CONTRIBUTION_A, MEMBER_A, 4.5, "2026-12-20"),
      contribution("000000000000000000000102", MEMBER_B, 1.25, "2026-12-21"),
      contribution("000000000000000000000103", "00000000000000000000000c", 2, "2026-12-21"),
    ],
    distributions: [
      distribution(DISTRIBUTION_A, 5, "2026-12-20"),
      distribution("000000000000000000000202", 4, "2026-12-21", { block: "B" }),
    ],
  });
  const result = await getManagerRiceDashboard({
    account: manager,
    UserModel: models.UserModel,
    ContributionModel: models.ContributionModel,
    DistributionModel: models.DistributionModel,
    now: new Date("2026-12-21T12:00:00.000Z"),
  });

  assert.deepEqual(result.summary, {
    totalCollected: 6.5,
    totalDistributed: 5,
    remainingBalance: 1.5,
  });
  assert.deepEqual(result.meta.availableBlocks, ["A"]);
  assert.equal(result.meta.block, "A");
  assert.deepEqual(result.blocks.map(({ block }) => block), ["A"]);
  assert.equal(result.blocks[0].members[0].totalContributed, 4.5);
  assert.equal(result.blocks[0].members.length, 1);
});

test("admin access can select Block B without including Block A inventory", async () => {
  const models = createModels({
    members: [member(MEMBER_A, "A"), member(MEMBER_B, "B")],
    contributions: [
      contribution(CONTRIBUTION_A, MEMBER_A, 8, "2026-12-20"),
      contribution("000000000000000000000102", MEMBER_B, 1.25, "2026-12-21"),
    ],
    distributions: [
      distribution(DISTRIBUTION_A, 5, "2026-12-20"),
      distribution("000000000000000000000202", 4, "2026-12-21", { block: "B" }),
    ],
  });
  const result = await getManagerRiceDashboard({
    account: {
      _id: "000000000000000000000001",
      role: "admin",
      managedBlocks: ["A", "B"],
      isDemo: false,
    },
    block: "B",
    UserModel: models.UserModel,
    ContributionModel: models.ContributionModel,
    DistributionModel: models.DistributionModel,
  });

  assert.deepEqual(result.summary, {
    totalCollected: 1.25,
    totalDistributed: 4,
    remainingBalance: -2.75,
  });
  assert.deepEqual(result.meta.availableBlocks, ["A", "B"]);
  assert.deepEqual(result.blocks.map(({ block }) => block), ["B"]);
  await assert.rejects(
    getManagerRiceDashboard({
      account: manager,
      block: "B",
      UserModel: models.UserModel,
      ContributionModel: models.ContributionModel,
      DistributionModel: models.DistributionModel,
    }),
    { statusCode: 403 }
  );
});

test("rice member detail returns newest history and a backend-calculated total", async () => {
  const models = createModels({
    members: [member(MEMBER_A, "A")],
    contributions: [
      contribution(CONTRIBUTION_A, MEMBER_A, 1.5, "2026-12-20"),
      contribution("000000000000000000000102", MEMBER_A, 2, "2026-12-21"),
    ],
  });
  const result = await getManagerRiceMemberDetail({
    account: manager,
    memberId: MEMBER_A,
    block: "A",
    UserModel: models.UserModel,
    ContributionModel: models.ContributionModel,
  });

  assert.equal(result.member.totalContributed, 3.5);
  assert.deepEqual(result.contributions.map(({ date }) => date), ["2026-12-21", "2026-12-20"]);
});

test("rice contributions persist idempotently and validate member, date, and quantity", async () => {
  const models = createModels({ members: [member(MEMBER_A, "A")] });
  const input = {
    account: manager,
    block: "A",
    memberId: MEMBER_A,
    date: "2026-12-21",
    quantity: 0.75,
    idempotencyKey: "rice-contribution-1",
    UserModel: models.UserModel,
    ContributionModel: models.ContributionModel,
    startSession: models.startSession,
  };
  const first = await createManagerRiceContribution(input);
  const retry = await createManagerRiceContribution(input);

  assert.equal(first.duplicate, false);
  assert.equal(retry.duplicate, true);
  assert.equal(models.state.contributions.length, 1);
  const negativeAdjustment = await createManagerRiceContribution({
    ...input,
    quantity: -1,
    idempotencyKey: "rice-contribution-2",
  });
  assert.equal(negativeAdjustment.duplicate, false);
  assert.equal(models.state.contributions.length, 2);
  await assert.rejects(
    createManagerRiceContribution({ ...input, date: "2026-02-30", idempotencyKey: "rice-contribution-3" }),
    { statusCode: 400 }
  );
});

test("rice distributions allow deficits, retain notes, and calculate running totals", async () => {
  const models = createModels({
    contributions: [contribution(CONTRIBUTION_A, MEMBER_A, 3, "2026-12-20")],
    distributions: [distribution(DISTRIBUTION_A, 2, "2026-12-20")],
  });
  const input = {
    account: manager,
    block: "A",
    date: "2026-12-21",
    quantity: 2.5,
    note: "Evening rice",
    idempotencyKey: "rice-distribution-1",
    DistributionModel: models.DistributionModel,
  };
  const first = await createManagerRiceDistribution(input);
  const retry = await createManagerRiceDistribution(input);
  const history = await getManagerRiceDistributions({
    account: manager,
    block: "A",
    ContributionModel: models.ContributionModel,
    DistributionModel: models.DistributionModel,
  });

  assert.equal(first.duplicate, false);
  assert.equal(retry.duplicate, true);
  assert.deepEqual(history.summary, {
    totalCollected: 3,
    totalDistributed: 4.5,
    remainingBalance: -1.5,
  });
  assert.equal(history.distributions[0].totalDistributedToDate, 4.5);
  assert.equal(history.distributions[0].note, "Evening rice");
});

test("rice endpoints reject accounts without manager responsibility", async () => {
  await assert.rejects(
    getManagerRiceDashboard({ account: { role: "member", isDemo: false } }),
    { statusCode: 403 }
  );
  await assert.rejects(
    getManagerRiceDashboard({ account: { role: "admin", isDemo: false } }),
    { statusCode: 403 }
  );
  const models = createModels();
  const adminResult = await getManagerRiceDashboard({
    account: {
      role: "admin",
      hasManagerResponsibilities: true,
      managedBlocks: ["A"],
      isDemo: false,
    },
    UserModel: models.UserModel,
    ContributionModel: models.ContributionModel,
    DistributionModel: models.DistributionModel,
  });
  assert.equal(adminResult.summary.remainingBalance, 0);
});

test("managers cannot create rice records for another block", async () => {
  const models = createModels({ members: [member(MEMBER_B, "B")] });
  const sharedInput = {
    account: manager,
    block: "B",
    date: "2026-12-21",
    quantity: 1,
    idempotencyKey: "rice-block-forbidden",
  };

  await assert.rejects(
    createManagerRiceContribution({
      ...sharedInput,
      memberId: MEMBER_B,
      UserModel: models.UserModel,
      ContributionModel: models.ContributionModel,
      startSession: models.startSession,
    }),
    { statusCode: 403 }
  );
  await assert.rejects(
    createManagerRiceDistribution({
      ...sharedInput,
      DistributionModel: models.DistributionModel,
    }),
    { statusCode: 403 }
  );
  assert.equal(models.state.contributions.length, 0);
  assert.equal(models.state.distributions.length, 0);
});

test("unassigned legacy rice records are preserved but excluded from block totals", async () => {
  const models = createModels({
    contributions: [{
      _id: CONTRIBUTION_A,
      member: MEMBER_A,
      quantity: 7,
      date: "2026-12-20",
      isDemo: false,
    }],
    distributions: [{
      _id: DISTRIBUTION_A,
      quantity: 3,
      date: "2026-12-20",
      isDemo: false,
    }],
  });
  const result = await getManagerRiceDashboard({
    account: manager,
    UserModel: models.UserModel,
    ContributionModel: models.ContributionModel,
    DistributionModel: models.DistributionModel,
  });

  assert.deepEqual(result.summary, {
    totalCollected: 0,
    totalDistributed: 0,
    remainingBalance: 0,
  });
  assert.equal(result.meta.unassignedLegacyCount, 2);
  assert.equal(models.state.contributions.length, 1);
  assert.equal(models.state.distributions.length, 1);
});
