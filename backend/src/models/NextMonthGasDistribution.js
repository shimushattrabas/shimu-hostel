import mongoose from "mongoose";

const nextMonthGasDistributionSchema = new mongoose.Schema(
  {
    billingMonth: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    totalAmount: { type: Number, min: 0, required: true, default: 0 },
    scope: {
      type: String,
      enum: ["all", "blockA", "blockB", "selected"],
      required: true,
      default: "all",
    },
    method: {
      type: String,
      enum: ["equal", "individual"],
      required: true,
      default: "equal",
    },
    eligibleMembers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    }],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    isDemo: { type: Boolean, required: true, default: false },
  },
  { timestamps: true }
);

nextMonthGasDistributionSchema.index(
  { billingMonth: 1, isDemo: 1 },
  { unique: true }
);

const NextMonthGasDistribution = mongoose.model(
  "NextMonthGasDistribution",
  nextMonthGasDistributionSchema
);

export default NextMonthGasDistribution;
