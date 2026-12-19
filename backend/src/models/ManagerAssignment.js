import mongoose from "mongoose";

const managerAssignmentSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    startMonth: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    activatedAt: {
      type: Date,
      default: null,
    },
    settledAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    settledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },
  },
  { timestamps: true }
);

managerAssignmentSchema.index({ startMonth: 1 }, { unique: true });
managerAssignmentSchema.index(
  { account: 1 },
  { unique: true, partialFilterExpression: { settledAt: null } }
);
managerAssignmentSchema.index({ settledAt: 1, startMonth: 1 });

const ManagerAssignment = mongoose.model("ManagerAssignment", managerAssignmentSchema);

export default ManagerAssignment;
