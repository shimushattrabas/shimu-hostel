import mongoose from "mongoose";

const riceContributionSchema = new mongoose.Schema(
  {
    member: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    block: {
      type: String,
      enum: ["A", "B"],
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.0001,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    isDemo: {
      type: Boolean,
      default: false,
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

riceContributionSchema.index({ isDemo: 1, date: -1, createdAt: -1 });
riceContributionSchema.index({ block: 1, isDemo: 1, date: -1, createdAt: -1 });
riceContributionSchema.index({ member: 1, date: -1, createdAt: -1 });
riceContributionSchema.index(
  { member: 1, isDemo: 1, idempotencyKey: 1 },
  { unique: true }
);

export default mongoose.model("RiceContribution", riceContributionSchema);
