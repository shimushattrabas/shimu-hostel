import mongoose from "mongoose";

const riceDistributionSchema = new mongoose.Schema(
  {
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
    note: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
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

riceDistributionSchema.index({ isDemo: 1, date: -1, createdAt: -1 });
riceDistributionSchema.index({ block: 1, isDemo: 1, date: -1, createdAt: -1 });
riceDistributionSchema.index({ isDemo: 1, idempotencyKey: 1 }, { unique: true });

export default mongoose.model("RiceDistribution", riceDistributionSchema);
