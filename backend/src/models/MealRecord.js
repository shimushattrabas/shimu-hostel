import mongoose from "mongoose";

const mealSlotSchema = new mongoose.Schema(
  {
    mealCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    riceCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ["verified", "not_recorded"],
      default: "not_recorded",
      required: true,
    },
  },
  { _id: false }
);

const mealRecordSchema = new mongoose.Schema(
  {
    // Member who consumed the meal
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Date key in YYYY-MM-DD format (business date; timezone rule must be confirmed)
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    // Block association for block-level aggregation integrity
    block: {
      type: String,
      enum: ["A", "B"],
      required: true,
    },

    breakfast: {
      type: mealSlotSchema,
      default: () => ({ status: "not_recorded", mealCount: 0, riceCount: 0 }),
    },

    lunch: {
      type: mealSlotSchema,
      default: () => ({ status: "not_recorded", mealCount: 0, riceCount: 0 }),
    },

    dinner: {
      type: mealSlotSchema,
      default: () => ({ status: "not_recorded", mealCount: 0, riceCount: 0 }),
    },

    guestMealCount: {
      type: Number,
      min: 0,
      max: 5,
    },

    guestRiceCount: {
      type: Number,
      min: 0,
    },

    // Overall record status for quick filtering/auditing
    status: {
      type: String,
      enum: ["verified", "partial", "not_recorded"],
      default: "not_recorded",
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

// Prevent double-counting: one record per member per date per data mode
mealRecordSchema.index({ user: 1, date: 1, isDemo: 1 }, { unique: true });
mealRecordSchema.index({ block: 1, date: 1, isDemo: 1 });
mealRecordSchema.index({ isDemo: 1, date: 1 });

const MealRecord = mongoose.model("MealRecord", mealRecordSchema);

export default MealRecord;
