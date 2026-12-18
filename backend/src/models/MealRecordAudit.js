import mongoose from "mongoose";

const mealRecordAuditSchema = new mongoose.Schema(
  {
    mealRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MealRecord",
      required: true,
      index: true,
    },

    actorAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },

    action: {
      type: String,
      enum: ["create", "update", "correction"],
      required: true,
    },

    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    after: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      default: "",
    },

    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    block: {
      type: String,
      enum: ["A", "B"],
      required: true,
    },

    // Demo data isolation
    isDemo: {
      type: Boolean,
      default: false,
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

mealRecordAuditSchema.index({ isDemo: 1, date: 1 });

const MealRecordAudit = mongoose.model("MealRecordAudit", mealRecordAuditSchema);

export default MealRecordAudit;
