import mongoose from "mongoose";

const depositRecordSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 128,
      default: undefined,
    },

    // Deposit date (YYYY-MM-DD). Current-month totals are computed from this date.
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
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

depositRecordSchema.index({ user: 1, date: 1, isDemo: 1 });
depositRecordSchema.index({ isDemo: 1, date: 1 });
depositRecordSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

const DepositRecord = mongoose.model("DepositRecord", depositRecordSchema);

export default DepositRecord;
