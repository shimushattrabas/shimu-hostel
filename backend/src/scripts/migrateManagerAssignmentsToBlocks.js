import "dotenv/config";
import mongoose from "mongoose";
import Account from "../models/Account.js";
import "../models/User.js";
import ManagerAssignment from "../models/ManagerAssignment.js";

const BLOCKS = ["A", "B"];
const apply = process.argv.includes("--apply");
const validBlock = (value) => BLOCKS.includes(value);

const resolveLegacyBlock = async (assignment) => {
  if (validBlock(assignment.block)) return assignment.block;
  if (assignment.block !== undefined && assignment.block !== null) {
    throw new Error(`Invalid block on an existing assignment in ${assignment.startMonth}.`);
  }
  const account = await Account.findById(assignment.account)
    .select("managedBlocks user")
    .populate("user", "block")
    .lean();
  const block = validBlock(account?.user?.block)
    ? account.user.block
    : account?.managedBlocks?.find(validBlock);
  if (!block) {
    throw new Error(`Cannot determine a block for an existing assignment in ${assignment.startMonth}.`);
  }
  return block;
};

const migrate = async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
  await mongoose.connect(process.env.MONGODB_URI);

  const assignments = await ManagerAssignment.collection.find({}).toArray();
  const assignmentsWithBlocks = [];
  for (const assignment of assignments) {
    assignmentsWithBlocks.push({
      assignment,
      block: await resolveLegacyBlock(assignment),
    });
  }

  const openSlots = new Set();
  for (const { assignment, block } of assignmentsWithBlocks) {
    if (assignment.settledAt != null) continue;
    const key = `${assignment.startMonth}:${block}`;
    if (openSlots.has(key)) {
      throw new Error(`Multiple open manager assignments already exist for ${key}.`);
    }
    openSlots.add(key);
  }

  const legacyRows = assignmentsWithBlocks.filter(
    ({ assignment }) => !validBlock(assignment.block)
  );
  console.log(`Assignments: ${assignments.length}; blocks to infer: ${legacyRows.length}.`);
  if (!apply) {
    console.log("Dry run only. Re-run with --apply to backfill blocks and migrate indexes.");
    return;
  }

  for (const { assignment, block } of legacyRows) {
    const result = await ManagerAssignment.collection.updateOne(
      {
        _id: assignment._id,
        $or: [{ block: { $exists: false } }, { block: null }],
      },
      { $set: { block } }
    );
    if (result.modifiedCount !== 1) {
      throw new Error(`Could not safely backfill assignment in ${assignment.startMonth}.`);
    }
  }

  await ManagerAssignment.collection.createIndex(
    { startMonth: 1, block: 1 },
    {
      name: "startMonth_1_block_1",
      unique: true,
      partialFilterExpression: { settledAt: null },
    }
  );

  const indexes = await ManagerAssignment.collection.listIndexes().toArray();
  const obsoleteIndex = indexes.find((index) => (
    index.unique &&
    index.key?.startMonth === 1 &&
    Object.keys(index.key).length === 1
  ));
  if (obsoleteIndex) {
    await ManagerAssignment.collection.dropIndex(obsoleteIndex.name);
  }

  console.log("Manager assignment blocks and unique indexes migrated.");
};

migrate()
  .catch((error) => {
    console.error("Manager assignment migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
